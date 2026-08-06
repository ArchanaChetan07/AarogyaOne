import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomOtp } from '../../common/crypto.util';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { ComplianceService } from '../compliance/compliance.service';

const CREATABLE_STAFF_ROLES: Role[] = [
  Role.CARE_MANAGER,
  Role.NURSE,
  Role.CLINICIAN,
  Role.OPS_ADMIN,
  Role.EMPLOYER_ADMIN,
  Role.PARTNER_CLINIC,
  Role.PARTNER_LAB,
  Role.PARTNER_PHARMACY,
];

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly redis: RedisService,
    private readonly compliance: ComplianceService,
  ) {}

  async requestOtp(phone: string) {
    const isProd = process.env.NODE_ENV === 'production';
    const code = isProd
      ? randomOtp(6)
      : (process.env.OTP_DEV_CODE ?? randomOtp(6));
    await this.redis.set(`otp:${phone}`, code, 300);
    // Production: enqueue SMS via MSG91/Twilio
    await this.redis.enqueue('sms.otp', { phone, code });
    return {
      ok: true,
      message: isProd
        ? 'OTP sent'
        : 'OTP stored (dev may return code when OTP_DEV_CODE set)',
      devCode: isProd ? undefined : code,
    };
  }

  async verifyOtp(phone: string, code: string, name?: string) {
    const expected = await this.redis.get(`otp:${phone}`);
    if (!expected || code !== expected) {
      throw new UnauthorizedException('Invalid OTP');
    }
    await this.redis.set(`otp:${phone}`, '', 1);

    let user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          phone,
          name: name ?? `Member ${phone.slice(-4)}`,
          role: Role.MEMBER,
          memberProfile: {
            create: { city: 'Bengaluru' },
          },
        },
      });
      await this.compliance.recordConsent(user.id, 'DATA_PROCESSING', true);
    }

    // Link employer roster → member if phone matches
    const roster = await this.prisma.employerRosterRow.findFirst({
      where: { phone, eligible: true },
    });
    if (roster) {
      await this.prisma.memberProfile.updateMany({
        where: { userId: user.id },
        data: { employerId: roster.employerId },
      });
    }

    await this.compliance.audit({
      actorId: user.id,
      action: 'auth.otp_login',
      resource: 'User',
      resourceId: user.id,
      phi: false,
    });

    return this.tokenFor(
      user.id,
      user.role,
      user.phone ?? undefined,
      user.email ?? undefined,
    );
  }

  async staffLogin(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user?.passwordHash) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');
    return this.tokenFor(
      user.id,
      user.role,
      user.phone ?? undefined,
      user.email ?? undefined,
    );
  }

  async registerStaff(
    actorId: string,
    actorRole: Role,
    input: {
      email: string;
      password: string;
      name: string;
      role: Role;
      phone?: string;
      registrationNo?: string;
      partnerId?: string;
      employerId?: string;
    },
  ) {
    if (actorRole !== Role.SUPER_ADMIN && actorRole !== Role.OPS_ADMIN) {
      throw new ForbiddenException('Only ops/super admin can create staff');
    }
    if (input.role === Role.SUPER_ADMIN && actorRole !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('Only SUPER_ADMIN can create SUPER_ADMIN');
    }
    if (!CREATABLE_STAFF_ROLES.includes(input.role) && input.role !== Role.SUPER_ADMIN) {
      throw new BadRequestException('Invalid staff role');
    }
    if (input.role === Role.SUPER_ADMIN && actorRole !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('Cannot create SUPER_ADMIN');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email: input.email,
        phone: input.phone,
        name: input.name,
        role: input.role,
        passwordHash,
        clinicianProfile:
          input.role === Role.CLINICIAN
            ? {
                create: {
                  registrationNo: input.registrationNo ?? 'TMP-REG',
                  specialty: 'General Practice',
                  city: 'Bengaluru',
                  partnerId: input.partnerId,
                },
              }
            : undefined,
      },
    });

    await this.compliance.audit({
      actorId,
      action: 'auth.staff_register',
      resource: 'User',
      resourceId: user.id,
      metadata: { role: input.role },
    });

    return {
      user: {
        id: user.id,
        role: user.role,
        email: user.email,
        phone: user.phone,
      },
    };
  }

  /** OIDC/SAML hook — stores IdP assertion mapping for employer SSO */
  async ssoCallback(input: {
    employerId: string;
    email: string;
    name: string;
    idpSubject: string;
  }) {
    const employer = await this.prisma.employer.findUnique({
      where: { id: input.employerId },
    });
    if (!employer?.ssoEnabled) {
      throw new BadRequestException('SSO not enabled for employer');
    }
    let user = await this.prisma.user.findUnique({
      where: { email: input.email },
    });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email: input.email,
          name: input.name,
          role: Role.EMPLOYER_ADMIN,
          passwordHash: await bcrypt.hash(randomOtp(12), 10),
        },
      });
    }
    await this.prisma.ssoIdentity.upsert({
      where: {
        employerId_idpSubject: {
          employerId: input.employerId,
          idpSubject: input.idpSubject,
        },
      },
      create: {
        employerId: input.employerId,
        userId: user.id,
        idpSubject: input.idpSubject,
        email: input.email,
      },
      update: { userId: user.id, email: input.email },
    });
    return this.tokenFor(user.id, user.role, undefined, user.email ?? undefined);
  }

  private tokenFor(
    sub: string,
    role: Role,
    phone?: string,
    email?: string,
  ) {
    const secret = process.env.JWT_SECRET;
    if (!secret && process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET required in production');
    }
    const accessToken = this.jwt.sign({ sub, role, phone, email });
    return { accessToken, user: { id: sub, role, phone, email } };
  }
}
