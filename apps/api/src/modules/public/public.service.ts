import { Injectable } from '@nestjs/common';
import {
  CARE_PROTOCOLS,
  DOCTOR_SPECIALTIES,
  FREQUENT_SPECIALTIES,
  PLAN_CATALOG,
  KARNATAKA_CITIES,
  KARNATAKA_CITY_NAMES,
  SERVICE_STATE,
  geographyStats,
} from '@aarogyaone/domain';
import { FEATURE_FLAGS, INDIA_REGION } from '@aarogyaone/config';
import { PrismaService } from '../../prisma/prisma.service';

/** Marketing copy for public plan cards (not stored in DB). */
const PLAN_BLURBS: Record<string, string> = {
  INDIVIDUAL_ESSENTIAL:
    'GP teleconsults, health record, basic network discounts',
  FAMILY_CARE: 'Up to 4 members, priority access, screening credit',
  CHRONIC_PLUS: 'Care manager, structured follow-ups, vitals programs',
  SENIOR_CARE:
    '60+ discount vs Essential · falls, polypharmacy & cognition protocols · caregiver mode',
  MATERNITY_CARE:
    'Pregnancy antenatal/postnatal + newborn home care · 4 nurse visits/mo · mother + baby seats',
  EMPLOYER_STANDARD: 'Employee cover with optional family add-on',
};

/** Open-source runtime stack used by AarogyaOne (local / OSS components). */
const OPEN_SOURCE_STACK = [
  { name: 'PostgreSQL', license: 'PostgreSQL', role: 'Primary database' },
  { name: 'Redis', license: 'BSD-3-Clause', role: 'Queues & realtime bus' },
  { name: 'NestJS', license: 'MIT', role: 'API framework' },
  { name: 'Prisma', license: 'Apache-2.0', role: 'ORM & migrations' },
  { name: 'React', license: 'MIT', role: 'Web UIs' },
  { name: 'Vite', license: 'MIT', role: 'Frontend tooling' },
  { name: 'Socket.IO', license: 'MIT', role: 'Care-console realtime' },
  { name: 'Passport JWT', license: 'MIT', role: 'Auth' },
  { name: 'ioredis', license: 'MIT', role: 'Redis client' },
  { name: 'bcryptjs', license: 'MIT', role: 'Password hashing' },
  { name: 'class-validator', license: 'MIT', role: 'DTO validation' },
  { name: 'Docker / Compose', license: 'Apache-2.0', role: 'Local infra' },
  {
    name: 'OpenStreetMap + Overpass',
    license: 'ODbL',
    role: 'Nearby clinics / hospitals / doctors / labs / pharmacies',
  },
] as const;

@Injectable()
export class PublicService {
  constructor(private readonly prisma: PrismaService) {}

  async catalog() {
    const [plans, clusters, partners, flags, counts] = await Promise.all([
      this.prisma.plan.findMany({
        where: { isActive: true },
        orderBy: { priceInrMonthly: 'asc' },
      }),
      this.prisma.networkCluster.findMany({
        where: { isActive: true },
        orderBy: [{ city: 'asc' }, { name: 'asc' }],
        select: { id: true, city: true, name: true },
      }),
      this.prisma.partner.findMany({
        where: { isActive: true },
        orderBy: [{ city: 'asc' }, { exclusivityRank: 'asc' }],
        select: {
          id: true,
          type: true,
          name: true,
          city: true,
          taluka: true,
          locality: true,
          exclusivity: true,
          qualityScore: true,
          clusterId: true,
        },
      }),
      this.prisma.featureFlag.findMany({
        select: { key: true, enabled: true },
      }),
      this.counts(),
    ]);

    const cities = [...new Set(clusters.map((c) => c.city))];

    const byRegion = KARNATAKA_CITIES.reduce(
      (acc, c) => {
        acc[c.region] = (acc[c.region] ?? 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );

    return {
      region: INDIA_REGION,
      state: SERVICE_STATE,
      geography: {
        state: SERVICE_STATE.name,
        stateCode: SERVICE_STATE.code,
        plannedCities: KARNATAKA_CITY_NAMES,
        cities,
        cityDefs: KARNATAKA_CITIES,
        regions: byRegion,
        stats: geographyStats(),
        coverageNote:
          'AarogyaOne operates as a Karnataka-wide care OS — cities/districts subdivided into taluks and sample villages/localities for partner routing.',
      },
      health: await this.healthSnippet(),
      plans: plans.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        priceInrMonthly: p.priceInrMonthly,
        maxSeats: p.maxSeats,
        includesChronic: p.includesChronic,
        isPePm: p.isPePm,
        teleconsultQuota: p.teleconsultQuota,
        detail: PLAN_BLURBS[p.code] ?? '',
      })),
      catalogFallback: PLAN_CATALOG,
      network: {
        cities,
        clusters,
        partners,
        partnerCountsByType: partners.reduce(
          (acc, p) => {
            acc[p.type] = (acc[p.type] ?? 0) + 1;
            return acc;
          },
          {} as Record<string, number>,
        ),
      },
      protocols: CARE_PROTOCOLS.map((code) => ({ code })),
      specialties: {
        all: DOCTOR_SPECIALTIES,
        frequent: FREQUENT_SPECIALTIES,
      },
      featureFlags: Object.fromEntries([
        ...Object.entries(FEATURE_FLAGS),
        ...flags.map((f) => [f.key, f.enabled] as const),
      ]),
      openSource: OPEN_SOURCE_STACK,
      demo: {
        note: 'Local dummy data — staff password password123; member OTP via /auth/otp/request',
        staff: [
          'admin@aarogyaone.in',
          'care@aarogyaone.in',
          'doctor@aarogyaone.in',
          'hr@acme.in',
          'lab@metro.in',
          'rx@generics.in',
        ],
        memberPhone: '+919900000001',
        employerId: 'seed-employer-acme',
      },
      counts,
      time: new Date().toISOString(),
    };
  }

  async counts() {
    const [
      plans,
      users,
      members,
      memberships,
      clusters,
      partners,
      slots,
      employers,
      rosterRows,
      flags,
    ] = await Promise.all([
      this.prisma.plan.count(),
      this.prisma.user.count(),
      this.prisma.memberProfile.count(),
      this.prisma.membership.count(),
      this.prisma.networkCluster.count(),
      this.prisma.partner.count(),
      this.prisma.availabilitySlot.count(),
      this.prisma.employer.count(),
      this.prisma.employerRosterRow.count(),
      this.prisma.featureFlag.count(),
    ]);
    return {
      plans,
      users,
      members,
      memberships,
      clusters,
      partners,
      slots,
      employers,
      rosterRows,
      flags,
    };
  }

  private async healthSnippet() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', db: 'ok' };
    } catch {
      return { status: 'degraded', db: 'unavailable' };
    }
  }
}
