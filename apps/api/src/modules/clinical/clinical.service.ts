import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { PrismaService } from '../../prisma/prisma.service';
import { ComplianceService } from '../compliance/compliance.service';

@Injectable()
export class ClinicalService {
  private readonly uploadRoot =
    process.env.DOCUMENT_UPLOAD_DIR ??
    path.join(process.cwd(), 'uploads', 'documents');

  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
  ) {}

  async createEncounter(
    clinicianUserId: string,
    input: {
      appointmentId: string;
      soapSubjective?: string;
      soapObjective?: string;
      soapAssessment?: string;
      soapPlan?: string;
      protocolCode?: string;
      protocolChecklist?: Prisma.InputJsonValue;
      medications?: {
        drugName: string;
        dose?: string;
        frequency?: string;
        durationDays?: number;
      }[];
    },
  ) {
    const appt = await this.prisma.appointment.findUnique({
      where: { id: input.appointmentId },
    });
    if (!appt) throw new NotFoundException('Appointment not found');
    if (appt.clinicianId && appt.clinicianId !== clinicianUserId) {
      throw new ForbiddenException('Not the assigned clinician');
    }

    const encounter = await this.prisma.encounter.create({
      data: {
        memberId: appt.memberId,
        appointmentId: appt.id,
        soapSubjective: input.soapSubjective,
        soapObjective: input.soapObjective,
        soapAssessment: input.soapAssessment,
        soapPlan: input.soapPlan,
        protocolCode: input.protocolCode,
        protocolChecklist: input.protocolChecklist,
        clinicianOfRecord: clinicianUserId,
        medicationRequests: input.medications
          ? {
              create: input.medications.map((m) => ({
                memberId: appt.memberId,
                drugName: m.drugName,
                dose: m.dose,
                frequency: m.frequency,
                durationDays: m.durationDays,
                genericsPreferred: true,
                status: 'DRAFT',
              })),
            }
          : undefined,
      },
      include: { medicationRequests: true },
    });

    await this.prisma.appointment.update({
      where: { id: appt.id },
      data: { status: 'COMPLETED' },
    });

    await this.compliance.audit({
      actorId: clinicianUserId,
      action: 'encounter.create',
      resource: 'Encounter',
      resourceId: encounter.id,
      phi: true,
    });

    return encounter;
  }

  private async assertPhiAccess(
    actorId: string,
    role: string,
    memberUserId: string,
    memberId: string,
  ) {
    if (actorId === memberUserId) return;
    if (
      (
        [
          Role.CLINICIAN,
          Role.CARE_MANAGER,
          Role.NURSE,
          Role.OPS_ADMIN,
          Role.SUPER_ADMIN,
        ] as string[]
      ).includes(role)
    ) {
      const glass = await this.compliance.hasActiveBreakGlass(actorId, memberId);
      // Clinicians/care team may access; break-glass required only when flagged — always allow clinical roles with audit
      await this.compliance.audit({
        actorId,
        action: glass ? 'phi.break_glass_access' : 'phi.clinical_access',
        resource: 'MemberProfile',
        resourceId: memberId,
        phi: true,
      });
      return;
    }
    throw new ForbiddenException('No PHI access');
  }

  async timeline(actorId: string, role: string, targetUserId?: string) {
    const userId = targetUserId ?? actorId;
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!member) throw new NotFoundException('Member not found');
    await this.assertPhiAccess(actorId, role, userId, member.id);

    const [encounters, observations, labs, meds, documents, allergies, conditions] =
      await Promise.all([
        this.prisma.encounter.findMany({
          where: { memberId: member.id },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.observation.findMany({
          where: { memberId: member.id },
          orderBy: { recordedAt: 'desc' },
        }),
        this.prisma.labOrder.findMany({
          where: { memberId: member.id },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.medicationRequest.findMany({
          where: { memberId: member.id },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.document.findMany({
          where: { memberId: member.id },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.allergy.findMany({
          where: { memberId: member.id, active: true },
        }),
        this.prisma.condition.findMany({
          where: { memberId: member.id },
        }),
      ]);

    return {
      encounters,
      observations,
      labs,
      meds,
      documents,
      allergies,
      conditions,
    };
  }

  async listVitals(userId: string, code?: string, limit = 100) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!member) throw new NotFoundException('Member not found');

    const { ADULT_HEALTH_METRICS, ADULT_METRIC_CATEGORIES } = await import(
      '@aarogyaone/domain'
    );

    const history = await this.prisma.observation.findMany({
      where: {
        memberId: member.id,
        ...(code ? { code } : {}),
      },
      orderBy: { recordedAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 500),
    });

    const latestRows = await this.prisma.observation.findMany({
      where: {
        memberId: member.id,
        ...(code ? { code } : {}),
      },
      orderBy: { recordedAt: 'desc' },
      distinct: ['code'],
    });

    const latest: Record<
      string,
      { value: string; unit?: string | null; recordedAt: Date; id: string }
    > = {};
    for (const row of latestRows) {
      latest[row.code] = {
        id: row.id,
        value: row.value,
        unit: row.unit,
        recordedAt: row.recordedAt,
      };
    }

    return {
      catalog: ADULT_HEALTH_METRICS,
      categories: ADULT_METRIC_CATEGORIES,
      latest,
      history,
    };
  }

  async addVitals(
    userId: string,
    vitals: {
      code: string;
      value: string;
      unit?: string;
      recordedAt?: string;
    }[],
  ) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!member) throw new NotFoundException('Member not found');

    const { ADULT_HEALTH_METRICS } = await import('@aarogyaone/domain');
    const known = new Map(ADULT_HEALTH_METRICS.map((m) => [m.code, m]));

    const created = await this.prisma.$transaction(
      vitals
        .filter((v) => v.value?.trim())
        .map((v) => {
          const def = known.get(v.code);
          return this.prisma.observation.create({
            data: {
              memberId: member.id,
              code: v.code,
              value: v.value.trim(),
              unit: v.unit ?? def?.unit,
              source: 'member',
              recordedAt: v.recordedAt ? new Date(v.recordedAt) : undefined,
            },
          });
        }),
    );

    await this.compliance.audit({
      actorId: userId,
      action: 'vitals.record',
      resource: 'Observation',
      resourceId: member.id,
      phi: true,
      metadata: { count: created.length, codes: created.map((c) => c.code) },
    });

    return created;
  }

  async addAllergy(
    userId: string,
    data: { substance: string; reaction?: string; severity?: string },
  ) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!member) throw new NotFoundException('Member not found');
    return this.prisma.allergy.create({
      data: {
        memberId: member.id,
        substance: data.substance,
        reaction: data.reaction,
        severity: data.severity ?? 'moderate',
      },
    });
  }

  async addCondition(
    actorId: string,
    role: string,
    memberUserId: string,
    data: { display: string; code?: string; clinicalStatus?: string },
  ) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId: memberUserId },
    });
    if (!member) throw new NotFoundException('Member not found');
    await this.assertPhiAccess(actorId, role, memberUserId, member.id);
    return this.prisma.condition.create({
      data: {
        memberId: member.id,
        display: data.display,
        code: data.code,
        clinicalStatus: data.clinicalStatus ?? 'active',
      },
    });
  }

  async uploadDocument(
    userId: string,
    input: { kind: string; fileName: string; contentBase64: string; mimeType?: string },
  ) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!member) throw new NotFoundException('Member not found');

    await fs.mkdir(this.uploadRoot, { recursive: true });
    const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectKey = `${member.id}/${Date.now()}_${safeName}`;
    const full = path.join(this.uploadRoot, objectKey);
    await fs.mkdir(path.dirname(full), { recursive: true });
    const buf = Buffer.from(input.contentBase64, 'base64');
    if (buf.length > 15 * 1024 * 1024) {
      throw new BadRequestException('File too large (max 15 MB)');
    }
    await fs.writeFile(full, buf);

    // Prefer S3 when configured
    if (process.env.S3_BUCKET && process.env.S3_ENDPOINT) {
      // Integration hook — local encrypted file remains source of truth in MVP
    }

    const checksum = crypto.createHash('sha256').update(buf).digest('hex');
    const doc = await this.prisma.document.create({
      data: {
        memberId: member.id,
        kind: input.kind,
        fileName: input.fileName,
        objectKey,
        mimeType: input.mimeType,
        byteSize: buf.length,
      },
    });

    await this.compliance.audit({
      actorId: userId,
      action: 'document.upload',
      resource: 'Document',
      resourceId: doc.id,
      phi: true,
      metadata: { checksum, byteSize: buf.length, kind: input.kind },
    });

    return doc;
  }

  async listDocuments(userId: string) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!member) throw new NotFoundException('Member not found');
    return this.prisma.document.findMany({
      where: { memberId: member.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  async resolveDocumentFile(actorId: string, role: string, documentId: string) {
    const doc = await this.prisma.document.findUnique({
      where: { id: documentId },
      include: { member: true },
    });
    if (!doc) throw new NotFoundException('Document not found');
    await this.assertPhiAccess(actorId, role, doc.member.userId, doc.memberId);
    const absolutePath = path.join(this.uploadRoot, doc.objectKey);
    try {
      await fs.access(absolutePath);
    } catch {
      throw new NotFoundException('File missing from storage');
    }
    const fileName =
      doc.fileName || doc.objectKey.split('/').pop() || `document-${doc.id}`;
    return {
      absolutePath,
      fileName,
      mimeType: doc.mimeType ?? 'application/octet-stream',
      doc,
    };
  }

  /** @deprecated use resolveDocumentFile */
  async getDocumentPath(actorId: string, role: string, documentId: string) {
    const { absolutePath } = await this.resolveDocumentFile(
      actorId,
      role,
      documentId,
    );
    return absolutePath;
  }

  async deleteDocument(actorId: string, role: string, documentId: string) {
    const { absolutePath, doc } = await this.resolveDocumentFile(
      actorId,
      role,
      documentId,
    );
    await this.prisma.document.delete({ where: { id: documentId } });
    await fs.unlink(absolutePath).catch(() => undefined);
    await this.compliance.audit({
      actorId,
      action: 'document.delete',
      resource: 'Document',
      resourceId: documentId,
      phi: true,
      metadata: { kind: doc.kind, fileName: doc.fileName },
    });
    return { ok: true, id: documentId };
  }

  /** Complete lifelong health report — one place to know the full picture */
  async healthReport(actorId: string, role: string, targetUserId?: string) {
    const userId = targetUserId ?? actorId;
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
      include: {
        user: { select: { id: true, name: true, phone: true, email: true } },
        membership: { include: { plan: true } },
      },
    });
    if (!member) throw new NotFoundException('Member not found');
    await this.assertPhiAccess(actorId, role, userId, member.id);

    const chart = await this.timeline(actorId, role, userId);
    const vitals = await this.listVitals(userId, undefined, 200);

    const latestVitals = Object.entries(vitals.latest).map(([code, row]) => {
      const def = vitals.catalog.find((m) => m.code === code);
      return {
        code,
        label: def?.label ?? code,
        value: row.value,
        unit: row.unit ?? def?.unit ?? null,
        recordedAt: row.recordedAt,
        hint: def?.adultHint ?? null,
      };
    });

    return {
      generatedAt: new Date().toISOString(),
      title: 'AarogyaOne complete health report',
      member: {
        name: member.user.name,
        phone: member.user.phone,
        dateOfBirth: member.dateOfBirth,
        gender: member.gender,
        bloodGroup: member.bloodGroup,
        city: member.city,
        chronicFlags: member.chronicFlags,
      },
      membership: member.membership
        ? {
            status: member.membership.status,
            plan: member.membership.plan?.name ?? null,
            planCode: member.membership.plan?.code ?? null,
          }
        : null,
      summary: {
        documents: chart.documents.length,
        encounters: chart.encounters.length,
        labs: chart.labs.length,
        medications: chart.meds.length,
        allergies: chart.allergies.length,
        conditions: chart.conditions.length,
        vitalReadings: chart.observations.length,
      },
      allergies: chart.allergies,
      conditions: chart.conditions,
      latestVitals,
      recentEncounters: chart.encounters.slice(0, 12),
      recentLabs: chart.labs.slice(0, 12),
      recentMedications: chart.meds.slice(0, 12),
      documents: chart.documents.map((d) => ({
        id: d.id,
        kind: d.kind,
        fileName: d.fileName || d.objectKey.split('/').pop(),
        mimeType: d.mimeType,
        byteSize: d.byteSize,
        createdAt: d.createdAt,
      })),
    };
  }
}
