import { Injectable } from '@nestjs/common';
import { FEATURE_FLAGS } from '@aarogyaone/config';
import { ExclusivityTier, PartnerType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const TIER_RANK: Record<ExclusivityTier, number> = {
  PREFERRED: 1,
  STANDARD: 2,
  RESTRICTED: 3,
};

@Injectable()
export class NetworkService {
  constructor(private readonly prisma: PrismaService) {}

  async createCluster(city: string, name: string) {
    return this.prisma.networkCluster.create({
      data: { city, name },
    });
  }

  listClusters(city?: string) {
    return this.prisma.networkCluster.findMany({
      where: city ? { city } : undefined,
      include: { partners: true },
      orderBy: [{ city: 'asc' }, { name: 'asc' }],
    });
  }

  async createPartner(input: {
    type: PartnerType;
    name: string;
    city: string;
    clusterId?: string;
    exclusivity?: ExclusivityTier;
    qualityScore?: number;
    feeScheduleJson?: Prisma.InputJsonValue;
  }) {
    const exclusivity = input.exclusivity ?? ExclusivityTier.STANDARD;
    return this.prisma.partner.create({
      data: {
        ...input,
        exclusivity,
        exclusivityRank: TIER_RANK[exclusivity],
        status: 'ACTIVE',
        isActive: true,
      },
    });
  }

  listPartners(filters?: {
    city?: string;
    type?: PartnerType;
    /** Admin listing should include pending clinic registrations */
    includeInactive?: boolean;
    /** When set, return only this partner (partner-portal scoping) */
    partnerId?: string;
  }) {
    return this.prisma.partner.findMany({
      where: {
        ...(filters?.includeInactive ? {} : { isActive: true }),
        city: filters?.city,
        type: filters?.type,
        id: filters?.partnerId,
      },
      orderBy: [{ exclusivityRank: 'asc' }, { qualityScore: 'desc' }],
    });
  }

  async partnerIdForUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { partnerId: true },
    });
    return user?.partnerId ?? null;
  }

  async routePartner(type: PartnerType, city: string) {
    // Always scope by city for clinical safety; MULTI_CITY only enables multi-city config
    const partners = await this.prisma.partner.findMany({
      where: {
        type,
        isActive: true,
        city,
        exclusivity: { in: ['PREFERRED', 'STANDARD'] },
      },
      orderBy: [{ exclusivityRank: 'asc' }, { qualityScore: 'desc' }],
    });
    if (!partners.length && FEATURE_FLAGS.MULTI_CITY) {
      // Fall back only within same type nationally if city has zero partners
      return this.prisma.partner.findFirst({
        where: {
          type,
          isActive: true,
          exclusivity: { in: ['PREFERRED', 'STANDARD'] },
        },
        orderBy: [{ exclusivityRank: 'asc' }, { qualityScore: 'desc' }],
      });
    }
    return partners[0] ?? null;
  }

  async recordAuditCheck(
    partnerId: string,
    kind: string,
    score: number,
    notes?: string,
  ) {
    const check = await this.prisma.partnerAuditCheck.create({
      data: { partnerId, kind, score, notes },
    });
    const checks = await this.prisma.partnerAuditCheck.findMany({
      where: { partnerId },
    });
    const avg =
      checks.reduce((s, c) => s + c.score, 0) / Math.max(checks.length, 1);
    await this.prisma.partner.update({
      where: { id: partnerId },
      data: { qualityScore: Math.round(avg * 10) / 10 },
    });
    return check;
  }

  cities() {
    return this.prisma.networkCluster.findMany({
      distinct: ['city'],
      select: { city: true },
      orderBy: { city: 'asc' },
    });
  }
}
