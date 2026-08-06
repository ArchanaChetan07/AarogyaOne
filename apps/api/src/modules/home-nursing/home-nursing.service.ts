import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { HOME_NURSING } from '@aarogyaone/config';
import {
  HOME_NURSE_SERVICE_LABELS,
  HOME_NURSE_SERVICES,
  HOME_VISIT_STATUS_LABELS,
  type HomeNurseServiceCode,
} from '@aarogyaone/domain';
import { HomeVisitStatus, PlanCode, Role } from '@prisma/client';
import { ComplianceService } from '../compliance/compliance.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';

@Injectable()
export class HomeNursingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
    private readonly redis: RedisService,
  ) {}

  catalog() {
    return {
      services: HOME_NURSE_SERVICES.map((code) => ({
        code,
        label: HOME_NURSE_SERVICE_LABELS[code],
      })),
      statuses: Object.entries(HOME_VISIT_STATUS_LABELS).map(([code, label]) => ({
        code,
        label,
      })),
      pricing: {
        visitFeeInr: HOME_NURSING.visitFeeInr,
        overageCopayInr: HOME_NURSING.overageCopayInr,
        includedVisitsSenior: HOME_NURSING.includedVisitsSenior,
        includedVisitsFamily: HOME_NURSING.includedVisitsFamily,
        includedVisitsMaternity: HOME_NURSING.includedVisitsMaternity,
      },
      note: 'A licensed nurse visits your home for vitals, pregnancy/newborn care, dressings, and elder care.',
    };
  }

  private async pricingForMember(memberId: string) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { id: memberId },
      include: { membership: { include: { plan: true } } },
    });
    if (!member?.membership || member.membership.status !== 'ACTIVE') {
      return {
        coveredByPlan: false,
        feeInr: HOME_NURSING.visitFeeInr,
        copayInr: HOME_NURSING.visitFeeInr,
        includedLeft: 0,
      };
    }

    const planCode = member.membership.plan.code;
    const included =
      planCode === PlanCode.SENIOR_CARE
        ? HOME_NURSING.includedVisitsSenior
        : planCode === PlanCode.MATERNITY_CARE
          ? HOME_NURSING.includedVisitsMaternity
          : planCode === PlanCode.FAMILY_CARE
            ? HOME_NURSING.includedVisitsFamily
            : 0;

    const periodStart = member.membership.currentPeriodStart;
    const used = await this.prisma.homeNurseVisit.count({
      where: {
        memberId,
        coveredByPlan: true,
        status: { in: ['REQUESTED', 'ASSIGNED', 'EN_ROUTE', 'ARRIVED', 'IN_TREATMENT', 'COMPLETED'] },
        createdAt: { gte: periodStart },
      },
    });
    const includedLeft = Math.max(0, included - used);
    if (includedLeft > 0) {
      return {
        coveredByPlan: true,
        feeInr: 0,
        copayInr: 0,
        includedLeft,
      };
    }
    if (included > 0) {
      return {
        coveredByPlan: false,
        feeInr: HOME_NURSING.overageCopayInr,
        copayInr: HOME_NURSING.overageCopayInr,
        includedLeft: 0,
      };
    }
    return {
      coveredByPlan: false,
      feeInr: HOME_NURSING.visitFeeInr,
      copayInr: HOME_NURSING.visitFeeInr,
      includedLeft: 0,
    };
  }

  async request(
    actorUserId: string,
    memberUserId: string,
    input: {
      serviceType: string;
      reason: string;
      addressLine: string;
      city?: string;
      taluka?: string;
      locality?: string;
      preferredAt?: string;
    },
  ) {
    if (
      !(HOME_NURSE_SERVICES as readonly string[]).includes(input.serviceType)
    ) {
      throw new BadRequestException('Unknown home nurse service type');
    }
    if (!input.reason?.trim() || input.reason.trim().length < 5) {
      throw new BadRequestException('Describe the care need (≥ 5 chars)');
    }
    if (!input.addressLine?.trim()) {
      throw new BadRequestException('Home address is required');
    }

    const member = await this.prisma.memberProfile.findUnique({
      where: { userId: memberUserId },
    });
    if (!member) throw new NotFoundException('Member profile required');

    const price = await this.pricingForMember(member.id);
    const preferredAt = input.preferredAt
      ? new Date(input.preferredAt)
      : new Date(Date.now() + 2 * 3600_000);

    const visit = await this.prisma.homeNurseVisit.create({
      data: {
        memberId: member.id,
        requestedByUserId: actorUserId,
        serviceType: input.serviceType,
        reason: input.reason.trim(),
        addressLine: input.addressLine.trim(),
        city: input.city ?? member.city,
        taluka: input.taluka ?? member.taluka,
        locality: input.locality ?? member.locality,
        preferredAt,
        status: HomeVisitStatus.REQUESTED,
        feeInr: price.feeInr,
        copayInr: price.copayInr,
        coveredByPlan: price.coveredByPlan,
      },
      include: {
        member: { include: { user: { select: { name: true, phone: true } } } },
      },
    });

    if (price.copayInr > 0 && member.membershipId) {
      await this.prisma.payment.create({
        data: {
          membershipId: member.membershipId,
          amountInr: price.copayInr,
          status: 'home_nurse_pending',
          providerRef: `home_nurse_${visit.id}`,
        },
      });
    }

    await this.compliance.audit({
      actorId: actorUserId,
      action: 'home_nursing.request',
      resource: 'HomeNurseVisit',
      resourceId: visit.id,
      phi: true,
      metadata: {
        serviceType: input.serviceType,
        coveredByPlan: price.coveredByPlan,
        feeInr: price.feeInr,
      },
    });

    await this.redis.enqueue('whatsapp.outbound', {
      memberId: member.id,
      template: 'home_nurse_requested',
      text: `Home nurse visit requested (${HOME_NURSE_SERVICE_LABELS[input.serviceType as HomeNurseServiceCode]}). Status: Requested.`,
    });
    await this.redis.enqueue('care.home_nurse', {
      visitId: visit.id,
      city: visit.city,
    });

    return { visit, pricing: price };
  }

  async mine(userId: string) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!member) return [];
    return this.prisma.homeNurseVisit.findMany({
      where: { memberId: member.id },
      include: {
        nurse: { select: { id: true, name: true, phone: true } },
        requestedBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async forMember(memberId: string) {
    return this.prisma.homeNurseVisit.findMany({
      where: { memberId },
      include: {
        nurse: { select: { id: true, name: true, phone: true } },
        requestedBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async queue(city?: string) {
    return this.prisma.homeNurseVisit.findMany({
      where: {
        status: {
          in: [
            HomeVisitStatus.REQUESTED,
            HomeVisitStatus.ASSIGNED,
            HomeVisitStatus.EN_ROUTE,
            HomeVisitStatus.ARRIVED,
            HomeVisitStatus.IN_TREATMENT,
          ],
        },
        ...(city ? { city } : {}),
      },
      include: {
        member: {
          include: {
            user: { select: { name: true, phone: true } },
          },
        },
        nurse: { select: { id: true, name: true, phone: true } },
        requestedBy: { select: { id: true, name: true } },
      },
      orderBy: [{ preferredAt: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async myAssignments(nurseId: string) {
    return this.prisma.homeNurseVisit.findMany({
      where: {
        nurseId,
        status: {
          in: [
            HomeVisitStatus.ASSIGNED,
            HomeVisitStatus.EN_ROUTE,
            HomeVisitStatus.ARRIVED,
            HomeVisitStatus.IN_TREATMENT,
          ],
        },
      },
      include: {
        member: {
          include: { user: { select: { name: true, phone: true } } },
        },
      },
      orderBy: { preferredAt: 'asc' },
    });
  }

  private async getVisit(id: string) {
    const visit = await this.prisma.homeNurseVisit.findUnique({
      where: { id },
      include: {
        member: { include: { user: true, membership: true } },
        nurse: { select: { id: true, name: true, phone: true } },
      },
    });
    if (!visit) throw new NotFoundException('Home visit not found');
    return visit;
  }

  async claim(nurseId: string, role: string, visitId: string) {
    if (
      role !== Role.NURSE &&
      role !== Role.CARE_MANAGER &&
      role !== Role.OPS_ADMIN &&
      role !== Role.SUPER_ADMIN
    ) {
      throw new ForbiddenException('Only nurses/care staff can claim visits');
    }
    const visit = await this.getVisit(visitId);
    const isAdmin =
      role === Role.CARE_MANAGER ||
      role === Role.OPS_ADMIN ||
      role === Role.SUPER_ADMIN;
    if (visit.status === HomeVisitStatus.REQUESTED) {
      // nurses and care staff may claim open requests
    } else if (visit.status === HomeVisitStatus.ASSIGNED && isAdmin) {
      // only care/ops may reassign an already-claimed visit
    } else if (
      visit.status === HomeVisitStatus.ASSIGNED &&
      visit.nurseId === nurseId
    ) {
      return visit; // idempotent re-claim by same nurse
    } else {
      throw new BadRequestException(
        `Cannot claim visit in status ${visit.status}`,
      );
    }
    const updated = await this.prisma.homeNurseVisit.update({
      where: { id: visitId },
      data: {
        nurseId,
        status: HomeVisitStatus.ASSIGNED,
        assignedAt: new Date(),
        scheduledAt: visit.preferredAt ?? new Date(),
      },
      include: {
        member: { include: { user: { select: { name: true, phone: true } } } },
        nurse: { select: { id: true, name: true, phone: true } },
      },
    });
    await this.compliance.audit({
      actorId: nurseId,
      action: 'home_nursing.claim',
      resource: 'HomeNurseVisit',
      resourceId: visitId,
      phi: true,
    });
    await this.redis.enqueue('whatsapp.outbound', {
      memberId: visit.memberId,
      template: 'home_nurse_assigned',
      text: `A nurse has been assigned for your home visit (${updated.serviceType}).`,
    });
    return updated;
  }

  async transition(
    actorId: string,
    role: string,
    visitId: string,
    next: HomeVisitStatus,
    extras?: { treatmentNotes?: string; vitalsJson?: Record<string, string> },
  ) {
    const visit = await this.getVisit(visitId);
    const isNurse =
      visit.nurseId === actorId ||
      role === Role.CARE_MANAGER ||
      role === Role.OPS_ADMIN ||
      role === Role.SUPER_ADMIN;
    if (!isNurse) throw new ForbiddenException('Not the assigned nurse');

    const allowed: Record<string, HomeVisitStatus[]> = {
      ASSIGNED: [HomeVisitStatus.EN_ROUTE, HomeVisitStatus.CANCELLED],
      EN_ROUTE: [HomeVisitStatus.ARRIVED, HomeVisitStatus.CANCELLED],
      ARRIVED: [HomeVisitStatus.IN_TREATMENT, HomeVisitStatus.CANCELLED],
      IN_TREATMENT: [HomeVisitStatus.COMPLETED],
    };
    const from = visit.status;
    if (!allowed[from]?.includes(next)) {
      throw new BadRequestException(`Cannot move ${from} → ${next}`);
    }

    const data: Record<string, unknown> = { status: next };
    if (next === HomeVisitStatus.EN_ROUTE) data.enRouteAt = new Date();
    if (next === HomeVisitStatus.ARRIVED) data.arrivedAt = new Date();
    if (next === HomeVisitStatus.IN_TREATMENT) {
      data.treatmentStartedAt = new Date();
      if (extras?.treatmentNotes) data.treatmentNotes = extras.treatmentNotes;
      if (extras?.vitalsJson) data.vitalsJson = extras.vitalsJson;
    }
    if (next === HomeVisitStatus.COMPLETED) {
      data.completedAt = new Date();
      if (extras?.treatmentNotes) data.treatmentNotes = extras.treatmentNotes;
      if (extras?.vitalsJson) data.vitalsJson = extras.vitalsJson;
    }
    if (next === HomeVisitStatus.CANCELLED) data.cancelledAt = new Date();

    const updated = await this.prisma.homeNurseVisit.update({
      where: { id: visitId },
      data,
      include: {
        member: { include: { user: { select: { name: true, phone: true } } } },
        nurse: { select: { id: true, name: true, phone: true } },
      },
    });

    if (next === HomeVisitStatus.COMPLETED && extras?.vitalsJson) {
      const entries = Object.entries(extras.vitalsJson).filter(([, v]) => v);
      if (entries.length) {
        await this.prisma.observation.createMany({
          data: entries.map(([code, value]) => ({
            memberId: visit.memberId,
            code,
            value,
            unit: undefined,
            source: 'home_nurse',
            recordedAt: new Date(),
          })),
        });
      }
    }

    if (next === HomeVisitStatus.COMPLETED) {
      await this.prisma.utilizationEvent.create({
        data: {
          memberId: visit.memberId,
          kind: 'home_nurse_visit',
          costInr: visit.copayInr,
          marginInr: visit.coveredByPlan ? 80 : 150,
          city: visit.city,
        },
      });
    }

    await this.compliance.audit({
      actorId,
      action: `home_nursing.${next.toLowerCase()}`,
      resource: 'HomeNurseVisit',
      resourceId: visitId,
      phi: true,
      metadata: { from, to: next },
    });

    await this.redis.enqueue('whatsapp.outbound', {
      memberId: visit.memberId,
      template: 'home_nurse_status',
      text: `Home nurse update: ${HOME_VISIT_STATUS_LABELS[next]}.`,
    });

    return updated;
  }

  async cancel(actorId: string, role: string, visitId: string) {
    const visit = await this.getVisit(visitId);
    const isOwner = visit.member.userId === actorId;
    const isRequester = visit.requestedByUserId === actorId;
    const isStaff =
      role === Role.NURSE ||
      role === Role.CARE_MANAGER ||
      role === Role.OPS_ADMIN ||
      role === Role.SUPER_ADMIN;
    if (!isOwner && !isRequester && !isStaff) {
      throw new ForbiddenException('Cannot cancel this visit');
    }
    if (
      visit.status === HomeVisitStatus.COMPLETED ||
      visit.status === HomeVisitStatus.CANCELLED ||
      visit.status === HomeVisitStatus.IN_TREATMENT
    ) {
      throw new BadRequestException(`Cannot cancel visit in status ${visit.status}`);
    }
    return this.prisma.homeNurseVisit.update({
      where: { id: visitId },
      data: { status: HomeVisitStatus.CANCELLED, cancelledAt: new Date() },
    });
  }
}
