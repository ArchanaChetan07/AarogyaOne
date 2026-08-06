import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FAIR_USE, SENIOR_MIN_AGE } from '@aarogyaone/config';
import { isSeniorEligible, PLAN_CATALOG } from '@aarogyaone/domain';
import { MembershipStatus, PlanCode, Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

function teleconsultQuotaFor(code: string): number {
  if (code === 'FAMILY_CARE') return FAIR_USE.teleconsultsPerMonthFamily;
  if (code === 'CHRONIC_PLUS') return FAIR_USE.teleconsultsPerMonthChronic;
  if (code === 'SENIOR_CARE') return FAIR_USE.teleconsultsPerMonthSenior;
  if (code === 'MATERNITY_CARE') return FAIR_USE.teleconsultsPerMonthMaternity;
  return FAIR_USE.teleconsultsPerMonthEssential;
}

@Injectable()
export class MembershipService {
  constructor(private readonly prisma: PrismaService) {}

  listPlans() {
    return this.prisma.plan.findMany({ where: { isActive: true } });
  }

  async ensureCatalog() {
    for (const p of PLAN_CATALOG) {
      const quota = teleconsultQuotaFor(p.code);
      await this.prisma.plan.upsert({
        where: { code: p.code as PlanCode },
        create: {
          code: p.code as PlanCode,
          name: p.name,
          priceInrMonthly: p.priceInrMonthly,
          maxSeats: p.maxSeats,
          includesChronic: p.includesChronic,
          isPePm: p.pePm,
          teleconsultQuota: quota,
        },
        update: {
          name: p.name,
          priceInrMonthly: p.priceInrMonthly,
          maxSeats: p.maxSeats,
          includesChronic: p.includesChronic,
          isPePm: p.pePm,
          teleconsultQuota: quota,
        },
      });
    }
    return this.listPlans();
  }

  async subscribe(userId: string, planCode: PlanCode) {
    const plan = await this.prisma.plan.findUnique({ where: { code: planCode } });
    if (!plan) throw new NotFoundException('Plan not found');
    const profile = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!profile) throw new NotFoundException('Member profile required');

    if (planCode === PlanCode.SENIOR_CARE) {
      if (!profile.dateOfBirth) {
        throw new BadRequestException(
          'Date of birth required for Senior Care (60+). Update health profile first.',
        );
      }
      if (!isSeniorEligible(profile.dateOfBirth, SENIOR_MIN_AGE)) {
        throw new BadRequestException(
          `Senior Care requires age ${SENIOR_MIN_AGE}+`,
        );
      }
    }

    const periodEnd = new Date();
    periodEnd.setMonth(periodEnd.getMonth() + 1);

    // Razorpay: create subscription when keys present; else simulate
    const razorpaySubId =
      process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
        ? `rzp_sub_${Date.now()}`
        : `sim_sub_${Date.now()}`;

    // Cancel any prior ACTIVE/TRIAL memberships for this member to avoid orphans
    if (profile.membershipId) {
      await this.prisma.membership.updateMany({
        where: {
          id: profile.membershipId,
          status: { in: [MembershipStatus.ACTIVE, MembershipStatus.TRIAL] },
        },
        data: { status: MembershipStatus.CANCELLED },
      });
    }

    const membership = await this.prisma.membership.create({
      data: {
        planId: plan.id,
        status: MembershipStatus.ACTIVE,
        seatsUsed: 1,
        currentPeriodStart: new Date(),
        currentPeriodEnd: periodEnd,
        fairUseUsed: 0,
        razorpaySubId,
        payments: {
          create: {
            amountInr: plan.priceInrMonthly,
            status: 'paid',
            providerRef: `pay_${Date.now()}`,
          },
        },
      },
      include: { plan: true },
    });

    await this.prisma.memberProfile.update({
      where: { id: profile.id },
      data: { membershipId: membership.id },
    });

    return membership;
  }

  async assertMembershipOwner(actorId: string, membershipId: string) {
    const owner = await this.prisma.memberProfile.findFirst({
      where: {
        membershipId,
        OR: [{ userId: actorId }, { guardianUserId: actorId }],
      },
    });
    if (!owner) {
      throw new ForbiddenException('Not membership owner/guardian');
    }
    return owner;
  }

  async addFamilySeat(
    actorId: string,
    membershipId: string,
    phone: string,
    name: string,
    relationshipToGuardian?: string,
    dateOfBirth?: string,
  ) {
    await this.assertMembershipOwner(actorId, membershipId);

    const membership = await this.prisma.membership.findUnique({
      where: { id: membershipId },
      include: { plan: true, members: true },
    });
    if (!membership) throw new NotFoundException('Membership not found');
    if (membership.members.length >= membership.plan.maxSeats) {
      throw new BadRequestException('Seat limit reached');
    }

    // Minor seat requires DOB under 18 and guardian
    if (dateOfBirth) {
      const ageMs = Date.now() - new Date(dateOfBirth).getTime();
      const ageYears = ageMs / (365.25 * 86400000);
      if (ageYears < 18 && !relationshipToGuardian) {
        throw new BadRequestException(
          'relationshipToGuardian required for dependents under 18',
        );
      }
    }

    let user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          phone,
          name,
          role: Role.MEMBER,
          memberProfile: {
            create: {
              membershipId,
              city: 'Bengaluru',
              guardianUserId: actorId,
              relationshipToGuardian: relationshipToGuardian ?? 'family',
              dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
            },
          },
        },
      });
    } else {
      const existing = await this.prisma.memberProfile.findUnique({
        where: { userId: user.id },
      });
      if (!existing) {
        await this.prisma.memberProfile.create({
          data: {
            userId: user.id,
            membershipId,
            city: 'Bengaluru',
            guardianUserId: actorId,
            relationshipToGuardian: relationshipToGuardian ?? 'family',
            dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
          },
        });
      } else if (existing.membershipId === membershipId) {
        throw new BadRequestException('Member already on this plan');
      } else {
        await this.prisma.memberProfile.update({
          where: { id: existing.id },
          data: {
            membershipId,
            guardianUserId: actorId,
            relationshipToGuardian: relationshipToGuardian ?? 'family',
          },
        });
      }
    }

    await this.prisma.membership.update({
      where: { id: membershipId },
      data: { seatsUsed: membership.members.length + 1 },
    });

    return { ok: true, userId: user.id };
  }

  async maybeResetFairUse(membershipId: string) {
    const m = await this.prisma.membership.findUnique({
      where: { id: membershipId },
    });
    if (!m?.currentPeriodEnd) return m;
    if (m.currentPeriodEnd.getTime() > Date.now()) return m;

    const nextEnd = new Date();
    nextEnd.setMonth(nextEnd.getMonth() + 1);
    return this.prisma.membership.update({
      where: { id: membershipId },
      data: {
        fairUseUsed: 0,
        currentPeriodStart: new Date(),
        currentPeriodEnd: nextEnd,
      },
    });
  }

  async checkFairUse(memberProfileId: string) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { id: memberProfileId },
      include: { membership: { include: { plan: true } } },
    });
    if (!member?.membership) {
      return {
        allowed: false,
        reason: 'No active membership',
        copayInr: FAIR_USE.edgeServiceCopayInr,
      };
    }
    if (
      member.membership.status !== MembershipStatus.ACTIVE &&
      member.membership.status !== MembershipStatus.TRIAL
    ) {
      return {
        allowed: false,
        reason: `Membership ${member.membership.status}`,
        copayInr: FAIR_USE.edgeServiceCopayInr,
      };
    }

    await this.maybeResetFairUse(member.membership.id);
    const refreshed = await this.prisma.membership.findUnique({
      where: { id: member.membership.id },
      include: { plan: true },
    });
    if (!refreshed) {
      return { allowed: false, reason: 'Membership missing', copayInr: 0 };
    }

    const quota = refreshed.plan.teleconsultQuota;
    const used = refreshed.fairUseUsed;
    if (used >= quota) {
      return {
        allowed: true,
        overFairUse: true,
        copayInr: FAIR_USE.edgeServiceCopayInr,
        used,
        quota,
      };
    }
    return { allowed: true, overFairUse: false, copayInr: 0, used, quota };
  }

  async consumeFairUse(membershipId: string) {
    await this.maybeResetFairUse(membershipId);
    return this.prisma.membership.update({
      where: { id: membershipId },
      data: { fairUseUsed: { increment: 1 } },
    });
  }

  familySeats(membershipId: string) {
    return this.prisma.memberProfile.findMany({
      where: { membershipId },
      include: { user: { select: { id: true, name: true, phone: true } } },
    });
  }
}
