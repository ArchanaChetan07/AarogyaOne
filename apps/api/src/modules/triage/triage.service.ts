import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FEATURE_FLAGS } from '@aarogyaone/config';
import { ruleBasedTriage, TriageInput } from '@aarogyaone/domain';
import { TriageTier } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ComplianceService } from '../compliance/compliance.service';
import { TriageGateway } from './triage.gateway';

@Injectable()
export class TriageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
    private readonly gateway: TriageGateway,
  ) {}

  private async aiEnabled() {
    const flag = await this.prisma.featureFlag.findUnique({
      where: { key: 'AI_TRIAGE' },
    });
    if (flag) return flag.enabled;
    return FEATURE_FLAGS.AI_TRIAGE;
  }

  private async aiSuggest(input: TriageInput): Promise<TriageTier | undefined> {
    if (!(await this.aiEnabled())) return undefined;
    // Pluggable LLM hook — deterministic assist until model wired
    const endpoint = process.env.AI_TRIAGE_URL;
    if (endpoint) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        if (res.ok) {
          const data = (await res.json()) as { tier?: TriageTier };
          if (data.tier) return data.tier;
        }
      } catch {
        // fall through to heuristic
      }
    }
    const text = input.chiefComplaint.toLowerCase();
    if (text.includes('dizzy') || text.includes('fatigue')) return TriageTier.NURSE;
    if (text.includes('sugar') || text.includes('bp')) return TriageTier.NURSE;
    return undefined;
  }

  async createCase(
    userId: string,
    input: TriageInput & { channel?: string },
  ) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!member) throw new NotFoundException('Member profile required');

    const ruled = ruleBasedTriage(input);
    const aiTier = await this.aiSuggest(input);
    const tier = ruled.tier as TriageTier;
    const slaDueAt = new Date(
      Date.now() + (tier === 'EMERGENCY' ? 5 : 30) * 60_000,
    );

    const created = await this.prisma.triageCase.create({
      data: {
        memberId: member.id,
        channel: input.channel ?? 'pwa',
        chiefComplaint: input.chiefComplaint,
        redFlags: input.redFlags ?? [],
        tier,
        rationale: ruled.rationale,
        aiSuggested: Boolean(aiTier),
        aiSuggestionTier: aiTier,
        status: 'open',
        slaDueAt,
      },
    });

    await this.compliance.audit({
      actorId: userId,
      action: 'triage.create',
      resource: 'TriageCase',
      resourceId: created.id,
      phi: true,
      metadata: { tier, aiSuggested: Boolean(aiTier) },
    });

    this.gateway.emitQueueUpdate({ type: 'created', case: created });

    return {
      ...created,
      requiresHumanOverride: ruled.requiresHumanOverride || Boolean(aiTier),
      note: aiTier
        ? 'AI suggested an alternate tier; care team must confirm before routing.'
        : undefined,
    };
  }

  async override(
    caseId: string,
    actorId: string,
    humanOverrideTier: TriageTier,
  ) {
    const updated = await this.prisma.triageCase.update({
      where: { id: caseId },
      data: {
        humanOverrideTier,
        tier: humanOverrideTier,
        assignedToUserId: actorId,
        status: 'routed',
      },
    });
    await this.compliance.audit({
      actorId,
      action: 'triage.override',
      resource: 'TriageCase',
      resourceId: caseId,
      phi: true,
      metadata: { humanOverrideTier },
    });
    this.gateway.emitQueueUpdate({ type: 'override', case: updated });
    return updated;
  }

  async queue() {
    return this.prisma.triageCase.findMany({
      where: { status: { in: ['open', 'routed', 'assigned'] } },
      include: { member: { include: { user: true } } },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
  }

  async get(caseId: string) {
    const row = await this.prisma.triageCase.findUnique({
      where: { id: caseId },
      include: { member: true, appointment: true },
    });
    if (!row) throw new NotFoundException('Triage case not found');
    return row;
  }

  async assign(caseId: string, assigneeId: string) {
    const updated = await this.prisma.triageCase.update({
      where: { id: caseId },
      data: { assignedToUserId: assigneeId, status: 'assigned' },
    });
    this.gateway.emitQueueUpdate({ type: 'assigned', case: updated });
    return updated;
  }

  assertNotAutoDiagnose() {
    // Auto-diagnosis is always forbidden; env flag cannot enable it
    if (process.env.ALLOW_AUTO_DIAGNOSE === 'true') {
      // Log footgun but do not enable
    }
  }
}
