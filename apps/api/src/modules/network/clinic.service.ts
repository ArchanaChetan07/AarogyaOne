import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { NetworkService } from './network.service';

@Injectable()
export class ClinicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly network: NetworkService,
    private readonly jwt: JwtService,
  ) {}

  async register(input: {
    clinicName: string;
    city: string;
    taluka?: string;
    locality?: string;
    address?: string;
    contactName: string;
    contactEmail: string;
    contactPhone: string;
    password: string;
    registrationNo?: string;
    specialties?: string[];
    description?: string;
    clusterId?: string;
  }) {
    const email = input.contactEmail.toLowerCase().trim();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new BadRequestException('Email already registered');
    }

    let clusterId = input.clusterId;
    if (!clusterId && input.taluka) {
      const talukCluster = await this.prisma.networkCluster.findFirst({
        where: {
          city: input.city,
          name: `${input.taluka} Taluk`,
          isActive: true,
        },
      });
      clusterId = talukCluster?.id;
    }
    if (!clusterId) {
      const cluster = await this.prisma.networkCluster.findFirst({
        where: { city: input.city, isActive: true },
        orderBy: { name: 'asc' },
      });
      clusterId = cluster?.id;
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const partner = await this.prisma.partner.create({
      data: {
        type: 'CLINIC',
        name: input.clinicName,
        city: input.city,
        taluka: input.taluka,
        locality: input.locality,
        clusterId,
        address: input.address,
        contactPhone: input.contactPhone,
        contactEmail: email,
        registrationNo: input.registrationNo,
        specialties: input.specialties ?? [],
        description: input.description,
        status: 'PENDING',
        isActive: false,
        exclusivity: 'STANDARD',
        exclusivityRank: 2,
        qualityScore: 70,
      },
    });

    const user = await this.prisma.user.create({
      data: {
        email,
        phone: input.contactPhone,
        name: input.contactName,
        role: Role.PARTNER_CLINIC,
        passwordHash,
        partnerId: partner.id,
        city: input.city,
      },
    });

    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      role: user.role,
      email: user.email,
    });

    return {
      accessToken,
      user: { id: user.id, role: user.role, email: user.email },
      partner,
      message:
        'Clinic registered. Status is PENDING until AarogyaOne ops approves your site.',
    };
  }

  async requireClinicPartner(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        partner: {
          include: {
            cluster: true,
            auditChecks: { orderBy: { createdAt: 'desc' }, take: 10 },
            settlements: { orderBy: { createdAt: 'desc' }, take: 10 },
            clinicians: {
              include: {
                user: { select: { id: true, name: true, email: true } },
              },
            },
          },
        },
      },
    });
    if (!user?.partnerId || !user.partner || user.partner.type !== 'CLINIC') {
      throw new ForbiddenException('Clinic partner account required');
    }
    return { user, partner: user.partner };
  }

  async dashboard(userId: string) {
    const { partner } = await this.requireClinicPartner(userId);
    const clinicianUserIds = partner.clinicians.map((c) => c.userId);

    const [upcoming, openSlots, completedMonth] = await Promise.all([
      this.prisma.appointment.findMany({
        where: {
          clinicianId: { in: clinicianUserIds },
          status: { in: ['SCHEDULED', 'IN_PROGRESS'] },
          startsAt: { gte: new Date(Date.now() - 86400000) },
        },
        include: {
          member: { include: { user: { select: { name: true, phone: true } } } },
          clinician: { select: { name: true } },
        },
        orderBy: { startsAt: 'asc' },
        take: 40,
      }),
      this.prisma.availabilitySlot.count({
        where: {
          isBooked: false,
          startsAt: { gte: new Date() },
          clinicianId: { in: partner.clinicians.map((c) => c.id) },
        },
      }),
      this.prisma.appointment.count({
        where: {
          clinicianId: { in: clinicianUserIds },
          status: 'COMPLETED',
          startsAt: {
            gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
          },
        },
      }),
    ]);

    return {
      partner,
      stats: {
        doctors: partner.clinicians.length,
        openSlots,
        upcomingAppointments: upcoming.length,
        completedThisMonth: completedMonth,
        qualityScore: partner.qualityScore,
        settlementCount: partner.settlements.length,
      },
      upcoming,
      settlements: partner.settlements,
      auditChecks: partner.auditChecks,
    };
  }

  async updateProfile(
    userId: string,
    data: {
      name?: string;
      address?: string;
      contactPhone?: string;
      contactEmail?: string;
      registrationNo?: string;
      specialties?: string[];
      description?: string;
      operatingHours?: Record<string, string>;
      clusterId?: string;
    },
  ) {
    const { partner } = await this.requireClinicPartner(userId);
    return this.prisma.partner.update({
      where: { id: partner.id },
      data: {
        name: data.name,
        address: data.address,
        contactPhone: data.contactPhone,
        contactEmail: data.contactEmail,
        registrationNo: data.registrationNo,
        specialties: data.specialties,
        description: data.description,
        operatingHours: data.operatingHours,
        clusterId: data.clusterId,
      },
    });
  }

  async addDoctor(
    userId: string,
    input: {
      name: string;
      email: string;
      password: string;
      registrationNo: string;
      specialty?: string;
    },
  ) {
    const { partner } = await this.requireClinicPartner(userId);
    if (partner.status === 'REJECTED' || partner.status === 'SUSPENDED') {
      throw new BadRequestException(
        'Cannot add doctors while clinic is rejected or suspended',
      );
    }
    const email = input.email.toLowerCase().trim();
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new BadRequestException('Doctor email already exists');

    const passwordHash = await bcrypt.hash(input.password, 10);
    const created = await this.prisma.user.create({
      data: {
        email,
        name: input.name,
        role: Role.CLINICIAN,
        passwordHash,
        partnerId: partner.id,
        city: partner.city,
        clinicianProfile: {
          create: {
            registrationNo: input.registrationNo,
            specialty: input.specialty ?? 'General Practice',
            partnerId: partner.id,
            city: partner.city,
            clusterId: partner.clusterId ?? undefined,
            licenseStatus: 'UNVERIFIED',
            isPanelActive: false,
            councilName: 'Karnataka Medical Council',
          },
        },
      },
      include: { clinicianProfile: true },
    });

    if (created.clinicianProfile) {
      await this.prisma.licenseVerificationEvent.create({
        data: {
          clinicianProfileId: created.clinicianProfile.id,
          actorId: userId,
          fromStatus: null,
          toStatus: 'UNVERIFIED',
          action: 'license.create',
          notes: 'Doctor added — submit certificate for ops verification',
        },
      });
    }

    return {
      ...created,
      message:
        'Doctor created as UNVERIFIED. Upload registration certificate and submit for review before publishing slots.',
    };
  }

  async listSlots(userId: string) {
    const { partner } = await this.requireClinicPartner(userId);
    const clinicianIds = partner.clinicians.map((c) => c.id);
    return this.prisma.availabilitySlot.findMany({
      where: {
        clinicianId: { in: clinicianIds },
        startsAt: { gte: new Date(Date.now() - 7 * 86400000) },
      },
      include: {
        clinician: { include: { user: { select: { name: true } } } },
      },
      orderBy: { startsAt: 'asc' },
      take: 100,
    });
  }

  async publishSlots(
    userId: string,
    input: {
      clinicianProfileId: string;
      slots: { startsAt: string; endsAt: string }[];
    },
  ) {
    const { partner } = await this.requireClinicPartner(userId);
    const clin = partner.clinicians.find(
      (c) => c.id === input.clinicianProfileId,
    );
    if (!clin) throw new NotFoundException('Doctor not on this clinic panel');
    if (clin.licenseStatus !== 'VERIFIED' || !clin.isPanelActive) {
      throw new BadRequestException(
        `Cannot publish slots until doctor is VERIFIED (current: ${clin.licenseStatus}). Submit license for ops review.`,
      );
    }

    return this.prisma.$transaction(
      input.slots.map((s) =>
        this.prisma.availabilitySlot.create({
          data: {
            clinicianId: clin.id,
            startsAt: new Date(s.startsAt),
            endsAt: new Date(s.endsAt),
          },
        }),
      ),
    );
  }

  async listAppointments(userId: string) {
    const { partner } = await this.requireClinicPartner(userId);
    const clinicianUserIds = partner.clinicians.map((c) => c.userId);
    return this.prisma.appointment.findMany({
      where: { clinicianId: { in: clinicianUserIds } },
      include: {
        member: { include: { user: { select: { name: true, phone: true } } } },
        clinician: { select: { id: true, name: true } },
      },
      orderBy: { startsAt: 'desc' },
      take: 80,
    });
  }

  async setStatus(partnerId: string, status: string) {
    if (!['PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED'].includes(status)) {
      throw new BadRequestException('Invalid status');
    }
    return this.prisma.partner.update({
      where: { id: partnerId },
      data: {
        status,
        isActive: status === 'ACTIVE',
        exclusivity: status === 'ACTIVE' ? undefined : undefined,
      },
    });
  }

  publicClusters(city?: string) {
    return this.network.listClusters(city).then((rows) =>
      rows.map((c) => ({
        id: c.id,
        city: c.city,
        name: c.name,
      })),
    );
  }

  async publicCities() {
    const { KARNATAKA_CITIES, SERVICE_STATE } = await import(
      '@aarogyaone/domain'
    );
    const live = await this.prisma.networkCluster.findMany({
      where: { isActive: true },
      distinct: ['city'],
      select: { city: true },
      orderBy: { city: 'asc' },
    });
    const liveSet = new Set(live.map((c) => c.city));
    return {
      state: SERVICE_STATE,
      cities: KARNATAKA_CITIES.map((c) => ({
        ...c,
        seeded: liveSet.has(c.city),
      })),
    };
  }
}
