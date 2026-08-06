import { Injectable } from '@nestjs/common';
import { SeriesAMetricSnapshot } from '@aarogyaone/domain';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async recordNps(userId: string, score: number, comment?: string) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!member) return null;
    return this.prisma.npsResponse.create({
      data: { memberId: member.id, score, comment },
    });
  }

  async seriesAPack(): Promise<SeriesAMetricSnapshot & { generatedAt: string }> {
    const payingMembers = await this.prisma.membership.count({
      where: { status: 'ACTIVE' },
    });
    const cities = await this.prisma.networkCluster.findMany({
      distinct: ['city'],
      select: { city: true },
    });
    const members = await this.prisma.memberProfile.count();
    const withAppt = await this.prisma.appointment.findMany({
      distinct: ['memberId'],
      select: { memberId: true },
    });
    const activationRate = members ? withAppt.length / members : 0;

    const monthAgo = new Date(Date.now() - 30 * 86400000);
    const utilEvents = await this.prisma.utilizationEvent.count({
      where: { createdAt: { gte: monthAgo } },
    });
    const utilizationPerMemberMonth = payingMembers
      ? utilEvents / payingMembers
      : 0;

    const npsAgg = await this.prisma.npsResponse.aggregate({
      _avg: { score: true },
    });

    const marginAgg = await this.prisma.utilizationEvent.aggregate({
      where: { createdAt: { gte: monthAgo } },
      _sum: { marginInr: true, costInr: true },
    });
    const margin = marginAgg._sum.marginInr ?? 0;
    const cost = marginAgg._sum.costInr ?? 0;
    const revenueProxy = margin + cost;
    const grossMarginPct = revenueProxy ? (margin / revenueProxy) * 100 : null;

    const cancelled = await this.prisma.membership.count({
      where: { status: 'CANCELLED' },
    });
    const totalMemberships = await this.prisma.membership.count();
    const churnMonthlyPct = totalMemberships
      ? (cancelled / totalMemberships) * 100
      : null;

    const snapshot: SeriesAMetricSnapshot = {
      payingMembers,
      cities: cities.length,
      activationRate: Math.round(activationRate * 1000) / 1000,
      utilizationPerMemberMonth:
        Math.round(utilizationPerMemberMonth * 1000) / 1000,
      nps: npsAgg._avg.score ? Math.round(npsAgg._avg.score * 10) / 10 : null,
      grossMarginPct:
        grossMarginPct !== null ? Math.round(grossMarginPct * 10) / 10 : null,
      churnMonthlyPct:
        churnMonthlyPct !== null ? Math.round(churnMonthlyPct * 10) / 10 : null,
      ltvCac: null, // filled when CAC pipeline wired
      contributionMarginPerMemberMonthInr: payingMembers
        ? Math.round(margin / payingMembers)
        : null,
    };

    await this.prisma.metricSnapshot.create({
      data: {
        label: 'series_a_pack',
        payload: snapshot as unknown as Prisma.InputJsonValue,
      },
    });

    return { ...snapshot, generatedAt: new Date().toISOString() };
  }

  async cohortMargins() {
    const events = await this.prisma.utilizationEvent.findMany({
      include: { member: { include: { membership: { include: { plan: true } } } } },
      take: 5000,
    });
    const cohorts: Record<
      string,
      { events: number; marginInr: number; costInr: number }
    > = {};
    for (const e of events) {
      const key = e.member.membership?.plan.code ?? 'UNSUBSCRIBED';
      cohorts[key] ??= { events: 0, marginInr: 0, costInr: 0 };
      cohorts[key].events += 1;
      cohorts[key].marginInr += e.marginInr;
      cohorts[key].costInr += e.costInr;
    }
    return cohorts;
  }
}
