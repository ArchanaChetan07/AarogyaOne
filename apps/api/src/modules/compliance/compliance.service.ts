import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConsentType, Prisma } from '@prisma/client';
import { BACKUP_TARGETS } from '@aarogyaone/config';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ComplianceService {
  constructor(private readonly prisma: PrismaService) {}

  async recordConsent(
    subjectId: string,
    type: ConsentType,
    granted: boolean,
    meta?: { ip?: string; userAgent?: string; version?: string },
  ) {
    return this.prisma.consentRecord.create({
      data: {
        subjectId,
        type,
        granted,
        version: meta?.version ?? '2026.1',
        ip: meta?.ip,
        userAgent: meta?.userAgent,
      },
    });
  }

  async listConsents(subjectId: string) {
    return this.prisma.consentRecord.findMany({
      where: { subjectId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async requireTelemedicineConsent(subjectId: string) {
    const latest = await this.prisma.consentRecord.findFirst({
      where: { subjectId, type: 'TELEMEDICINE' },
      orderBy: { createdAt: 'desc' },
    });
    return Boolean(latest?.granted);
  }

  async audit(input: {
    actorId?: string;
    action: string;
    resource: string;
    resourceId?: string;
    phi?: boolean;
    metadata?: Prisma.InputJsonValue;
    ip?: string;
  }) {
    return this.prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        action: input.action,
        resource: input.resource,
        resourceId: input.resourceId,
        phi: input.phi ?? false,
        metadata: input.metadata,
        ip: input.ip,
      },
    });
  }

  async listAudit(limit = 100) {
    return this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  async requestBreakGlass(
    actorId: string,
    memberId: string,
    reason: string,
    durationMinutes = 60,
  ) {
    if (!reason || reason.trim().length < 10) {
      throw new BadRequestException('Break-glass reason must be ≥ 10 chars');
    }
    const member = await this.prisma.memberProfile.findUnique({
      where: { id: memberId },
    });
    if (!member) throw new NotFoundException('Member not found');

    const grant = await this.prisma.breakGlassGrant.create({
      data: {
        actorId,
        memberId,
        reason,
        expiresAt: new Date(Date.now() + durationMinutes * 60_000),
      },
    });
    await this.audit({
      actorId,
      action: 'phi.break_glass_grant',
      resource: 'BreakGlassGrant',
      resourceId: grant.id,
      phi: true,
      metadata: { memberId, reason, durationMinutes },
    });
    return grant;
  }

  async hasActiveBreakGlass(actorId: string, memberId: string) {
    const grant = await this.prisma.breakGlassGrant.findFirst({
      where: {
        actorId,
        memberId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    return Boolean(grant);
  }

  async revokeBreakGlass(actorId: string, grantId: string) {
    return this.prisma.breakGlassGrant.update({
      where: { id: grantId },
      data: { revokedAt: new Date() },
    });
  }

  telemedicineRules() {
    return {
      registeredPractitionerRequired: true,
      consentRequiredBeforeConsult: true,
      prescriptionAllowedForTele: true,
      clinicianOfRecordRequired: true,
      emergencyRedirectRequired: true,
      disclaimer:
        'Telemedicine consults follow applicable Indian telemedicine practice guidelines. Partner clinician remains clinician of record; AarogyaOne coordinates care.',
    };
  }

  backupDrPolicy() {
    return {
      region: 'ap-south-1',
      rpoMinutes: BACKUP_TARGETS.rpoMinutes,
      rtoMinutes: BACKUP_TARGETS.rtoMinutes,
      postgres:
        'Automated daily snapshots + WAL archiving (configure in Terraform)',
      objectStore: 'Versioned S3/MinIO bucket for reports/consents',
      drillCadence: 'Quarterly restore drill before employer expansion',
      restoreRunbook:
        '1) Identify snapshot 2) Restore to staging subnet 3) Run prisma migrate status 4) Validate PHI sample 5) Record drill in MetricSnapshot label=dr_drill',
      phiRetention:
        'Retain clinical records per counsel guidance; marketing consents separately revocable under DPDP',
      encryption:
        'RDS storage encrypted; S3 SSE-KMS CMK for documents; app-level checksum on upload',
    };
  }

  async recordDrDrill(notes: string) {
    return this.prisma.metricSnapshot.create({
      data: {
        label: 'dr_drill',
        payload: {
          notes,
          at: new Date().toISOString(),
          rpoMinutes: BACKUP_TARGETS.rpoMinutes,
          rtoMinutes: BACKUP_TARGETS.rtoMinutes,
        },
      },
    });
  }
}
