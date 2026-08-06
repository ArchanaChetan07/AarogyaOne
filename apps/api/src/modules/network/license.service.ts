import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  LICENSE_STATUSES,
  LICENSE_VERIFICATION_STEPS,
  looksLikeRegistrationNo,
  type LicenseStatus,
} from '@aarogyaone/domain';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ComplianceService } from '../compliance/compliance.service';
import { ClinicService } from './clinic.service';

const ACTIVE_STATUSES = new Set(LICENSE_STATUSES);

@Injectable()
export class LicenseService {
  private readonly uploadRoot =
    process.env.LICENSE_UPLOAD_DIR ??
    path.join(process.cwd(), 'uploads', 'licenses');

  constructor(
    private readonly prisma: PrismaService,
    private readonly clinics: ClinicService,
    private readonly compliance: ComplianceService,
  ) {}

  meta() {
    return {
      statuses: LICENSE_STATUSES,
      steps: LICENSE_VERIFICATION_STEPS,
      registries: [
        {
          id: 'nmr',
          name: 'NMC National Medical Register',
          url: 'https://nmr-nmc.abdm.gov.in/nmr/v3',
        },
        {
          id: 'hpr',
          name: 'ABDM Healthcare Professionals Registry',
          url: 'https://hprid.abdm.gov.in',
        },
        {
          id: 'kmc',
          name: 'Karnataka Medical Council (state lookup)',
          url: 'https://www.karnatakamedicalcouncil.com/',
        },
      ],
      note: 'Bulk licensed-doctor open data is not available. Ops verifies against official registries.',
    };
  }

  async submitForReview(
    clinicUserId: string,
    clinicianProfileId: string,
    input: {
      registrationNo: string;
      qualification?: string;
      councilName?: string;
      nmrId?: string;
      hprId?: string;
      specialty?: string;
      fileName?: string;
      contentBase64?: string;
      mimeType?: string;
      notes?: string;
    },
  ) {
    const { partner } = await this.clinics.requireClinicPartner(clinicUserId);
    if (!partner.clinicians.some((c) => c.id === clinicianProfileId)) {
      throw new NotFoundException('Doctor not on this clinic panel');
    }
    const clin = await this.prisma.clinicianProfile.findUnique({
      where: { id: clinicianProfileId },
    });
    if (!clin) throw new NotFoundException('Doctor not on this clinic panel');

    if (clin.licenseStatus === 'SUSPENDED') {
      throw new BadRequestException(
        'Suspended doctors cannot resubmit without ops clearance',
      );
    }

    const registrationNo = input.registrationNo.trim();
    if (!looksLikeRegistrationNo(registrationNo)) {
      throw new BadRequestException(
        'Registration number format looks invalid — use council number (e.g. KMC-12345)',
      );
    }

    // Fraud signal: same registration on a different verified doctor
    const clash = await this.prisma.clinicianProfile.findFirst({
      where: {
        registrationNo,
        licenseStatus: 'VERIFIED',
        NOT: { id: clinicianProfileId },
      },
      include: { user: { select: { name: true } } },
    });
    if (clash) {
      throw new BadRequestException(
        `Registration number already verified for another doctor (${clash.user.name}). Contact ops.`,
      );
    }

    let certificateObjectKey = clin.certificateObjectKey ?? undefined;
    let certificateFileName = clin.certificateFileName ?? undefined;
    let certificateMimeType = clin.certificateMimeType ?? undefined;

    if (input.contentBase64 && input.fileName) {
      await fs.mkdir(this.uploadRoot, { recursive: true });
      const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
      certificateObjectKey = `${clinicianProfileId}/${Date.now()}_${safeName}`;
      const full = path.join(this.uploadRoot, certificateObjectKey);
      await fs.mkdir(path.dirname(full), { recursive: true });
      const buf = Buffer.from(input.contentBase64, 'base64');
      if (buf.length < 100) {
        throw new BadRequestException('Certificate file too small');
      }
      if (buf.length > 8 * 1024 * 1024) {
        throw new BadRequestException('Certificate must be under 8MB');
      }
      await fs.writeFile(full, buf);
      certificateFileName = input.fileName;
      certificateMimeType = input.mimeType ?? 'application/octet-stream';
    }

    if (!certificateObjectKey) {
      throw new BadRequestException(
        'Certificate scan required (registration certificate / degree proof)',
      );
    }

    const fromStatus = clin.licenseStatus ?? 'UNVERIFIED';
    const updated = await this.prisma.clinicianProfile.update({
      where: { id: clinicianProfileId },
      data: {
        registrationNo,
        qualification: input.qualification,
        councilName: input.councilName ?? 'Karnataka Medical Council',
        nmrId: input.nmrId,
        hprId: input.hprId,
        specialty: input.specialty ?? clin.specialty,
        certificateObjectKey,
        certificateFileName,
        certificateMimeType,
        licenseStatus: 'PENDING_REVIEW',
        licenseSubmittedAt: new Date(),
        licenseRejectReason: null,
        isPanelActive: false,
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        partner: { select: { id: true, name: true, city: true } },
      },
    });

    await this.recordEvent({
      clinicianProfileId,
      actorId: clinicUserId,
      fromStatus,
      toStatus: 'PENDING_REVIEW',
      action: 'license.submit',
      notes: input.notes,
      metadata: {
        registrationNo,
        hasCertificate: true,
        checksum: certificateObjectKey
          ? crypto
              .createHash('sha256')
              .update(certificateObjectKey)
              .digest('hex')
          : undefined,
      },
    });

    return {
      clinician: updated,
      message:
        'Submitted for ops review. Check against NMC NMR / state council before activation.',
      steps: LICENSE_VERIFICATION_STEPS,
    };
  }

  async review(
    actorId: string,
    clinicianProfileId: string,
    input: {
      status: LicenseStatus;
      reason?: string;
      notes?: string;
      nmrId?: string;
      hprId?: string;
    },
  ) {
    if (!ACTIVE_STATUSES.has(input.status)) {
      throw new BadRequestException('Invalid license status');
    }
    if (
      !['VERIFIED', 'REJECTED', 'SUSPENDED', 'PENDING_REVIEW'].includes(
        input.status,
      )
    ) {
      throw new BadRequestException(
        'Ops can set VERIFIED, REJECTED, SUSPENDED, or PENDING_REVIEW',
      );
    }
    if (input.status === 'REJECTED' && !input.reason?.trim()) {
      throw new BadRequestException('Reject reason required');
    }

    const clin = await this.prisma.clinicianProfile.findUnique({
      where: { id: clinicianProfileId },
      include: { user: { select: { name: true, email: true } } },
    });
    if (!clin) throw new NotFoundException('Clinician not found');

    if (input.status === 'VERIFIED') {
      if (!clin.certificateObjectKey) {
        throw new BadRequestException(
          'Cannot verify without certificate on file',
        );
      }
      if (!looksLikeRegistrationNo(clin.registrationNo)) {
        throw new BadRequestException('Registration number invalid');
      }
    }

    const fromStatus = clin.licenseStatus;
    const updated = await this.prisma.clinicianProfile.update({
      where: { id: clinicianProfileId },
      data: {
        licenseStatus: input.status,
        isPanelActive: input.status === 'VERIFIED',
        licenseVerifiedAt: input.status === 'VERIFIED' ? new Date() : undefined,
        licenseVerifiedById: actorId,
        licenseRejectReason:
          input.status === 'REJECTED' ? input.reason : null,
        licenseNotes: input.notes,
        licenseLastCheckedAt: new Date(),
        nmrId: input.nmrId ?? clin.nmrId,
        hprId: input.hprId ?? clin.hprId,
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        partner: { select: { id: true, name: true, city: true } },
        licenseVerifiedBy: { select: { id: true, name: true, email: true } },
      },
    });

    await this.recordEvent({
      clinicianProfileId,
      actorId,
      fromStatus,
      toStatus: input.status,
      action: `license.${input.status.toLowerCase()}`,
      notes: input.reason ?? input.notes,
      metadata: { nmrId: input.nmrId, hprId: input.hprId },
    });

    await this.compliance.audit({
      actorId,
      action: `license.${input.status.toLowerCase()}`,
      resource: 'ClinicianProfile',
      resourceId: clinicianProfileId,
      phi: false,
      metadata: {
        doctor: clin.user.name,
        registrationNo: clin.registrationNo,
        fromStatus,
        toStatus: input.status,
      },
    });

    return updated;
  }

  async queue(status?: string) {
    return this.prisma.clinicianProfile.findMany({
      where: status
        ? { licenseStatus: status }
        : {
            licenseStatus: {
              in: ['PENDING_REVIEW', 'REJECTED', 'SUSPENDED', 'UNVERIFIED'],
            },
          },
      include: {
        user: { select: { id: true, name: true, email: true } },
        partner: { select: { id: true, name: true, city: true, status: true } },
        licenseEvents: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          include: { actor: { select: { name: true, email: true } } },
        },
      },
      orderBy: [{ licenseSubmittedAt: 'desc' }, { updatedAt: 'desc' }],
      take: 100,
    });
  }

  async history(clinicianProfileId: string) {
    return this.prisma.licenseVerificationEvent.findMany({
      where: { clinicianProfileId },
      include: { actor: { select: { name: true, email: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  /** Ensure clinician may publish slots / accept bookings. */
  async assertPracticeAllowed(clinicianProfileId: string) {
    const clin = await this.prisma.clinicianProfile.findUnique({
      where: { id: clinicianProfileId },
      include: { partner: true, user: { select: { name: true } } },
    });
    if (!clin) throw new NotFoundException('Clinician not found');
    if (clin.licenseStatus !== 'VERIFIED' || !clin.isPanelActive) {
      throw new ForbiddenException(
        `Dr. ${clin.user.name} is not license-verified (status: ${clin.licenseStatus}). Complete verification before slots/bookings.`,
      );
    }
    if (
      clin.partner &&
      (clin.partner.status !== 'ACTIVE' || !clin.partner.isActive)
    ) {
      throw new ForbiddenException(
        'Clinic partner is not ACTIVE — cannot publish slots',
      );
    }
    return clin;
  }

  private async recordEvent(input: {
    clinicianProfileId: string;
    actorId?: string;
    fromStatus?: string | null;
    toStatus: string;
    action: string;
    notes?: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.prisma.licenseVerificationEvent.create({
      data: {
        clinicianProfileId: input.clinicianProfileId,
        actorId: input.actorId,
        fromStatus: input.fromStatus ?? undefined,
        toStatus: input.toStatus,
        action: input.action,
        notes: input.notes,
        metadata: input.metadata
          ? (input.metadata as Prisma.InputJsonValue)
          : undefined,
      },
    });
  }
}
