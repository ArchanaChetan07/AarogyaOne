import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import {
  PLAN_CATALOG,
  KARNATAKA_CITIES,
  karnatakaClustersFlat,
} from '@aarogyaone/domain';
import { FAIR_USE } from '@aarogyaone/config';

const prisma = new PrismaClient();

async function main() {
  for (const p of PLAN_CATALOG) {
    const quota =
      p.code === 'FAMILY_CARE'
        ? FAIR_USE.teleconsultsPerMonthFamily
        : p.code === 'CHRONIC_PLUS'
          ? FAIR_USE.teleconsultsPerMonthChronic
          : p.code === 'SENIOR_CARE'
            ? FAIR_USE.teleconsultsPerMonthSenior
            : p.code === 'MATERNITY_CARE'
              ? FAIR_USE.teleconsultsPerMonthMaternity
              : FAIR_USE.teleconsultsPerMonthEssential;
    await prisma.plan.upsert({
      where: { code: p.code as never },
      create: {
        code: p.code as never,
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
        includesChronic: p.includesChronic,
        teleconsultQuota: quota,
      },
    });
  }

  // Statewide Karnataka clusters
  const clusterByKey: Record<string, string> = {};
  for (const c of karnatakaClustersFlat()) {
    const row = await prisma.networkCluster.upsert({
      where: { city_name: { city: c.city, name: c.name } },
      create: { city: c.city, name: c.name },
      update: { isActive: true },
    });
    clusterByKey[`${c.city}::${c.name}`] = row.id;
  }

  const blrEastId = clusterByKey['Bengaluru::East Cluster'];
  const blrSouthId = clusterByKey['Bengaluru::South Cluster'];
  const blrNorthId = clusterByKey['Bengaluru::North Cluster'];

  const tierRank = { PREFERRED: 1, STANDARD: 2, RESTRICTED: 3 } as const;

  // Bengaluru density + city hubs + taluk/village sample clinics
  const partners: {
    type: 'CLINIC' | 'LAB' | 'PHARMACY';
    name: string;
    city: string;
    taluka?: string;
    locality?: string;
    clusterId: string;
    exclusivity: 'PREFERRED' | 'STANDARD' | 'RESTRICTED';
    exclusivityRank: number;
    qualityScore: number;
    address?: string;
  }[] = [
    {
      type: 'CLINIC',
      name: 'Aarogya Partner Clinic East',
      city: 'Bengaluru',
      taluka: 'Bengaluru East',
      locality: 'Whitefield',
      clusterId: blrEastId,
      exclusivity: 'PREFERRED',
      exclusivityRank: tierRank.PREFERRED,
      qualityScore: 88,
      address: 'Whitefield, Bengaluru East Taluk',
    },
    {
      type: 'CLINIC',
      name: 'Aarogya Partner Clinic South',
      city: 'Bengaluru',
      taluka: 'Bengaluru South',
      locality: 'Jayanagar',
      clusterId: blrSouthId,
      exclusivity: 'STANDARD',
      exclusivityRank: tierRank.STANDARD,
      qualityScore: 80,
      address: 'Jayanagar, Bengaluru South Taluk',
    },
    {
      type: 'CLINIC',
      name: 'Aarogya Partner Clinic North',
      city: 'Bengaluru',
      taluka: 'Bengaluru North',
      locality: 'Yelahanka',
      clusterId: blrNorthId,
      exclusivity: 'STANDARD',
      exclusivityRank: tierRank.STANDARD,
      qualityScore: 78,
      address: 'Yelahanka, Bengaluru North Taluk',
    },
    {
      type: 'LAB',
      name: 'Metro Diagnostics',
      city: 'Bengaluru',
      taluka: 'Bengaluru East',
      locality: 'KR Puram',
      clusterId: blrEastId,
      exclusivity: 'PREFERRED',
      exclusivityRank: tierRank.PREFERRED,
      qualityScore: 90,
      address: 'KR Puram, Bengaluru East Taluk',
    },
    {
      type: 'LAB',
      name: 'City Path Lab',
      city: 'Bengaluru',
      taluka: 'Bengaluru South',
      locality: 'BTM Layout',
      clusterId: blrSouthId,
      exclusivity: 'STANDARD',
      exclusivityRank: tierRank.STANDARD,
      qualityScore: 82,
      address: 'BTM Layout, Bengaluru South Taluk',
    },
    {
      type: 'PHARMACY',
      name: 'Generics First Pharmacy',
      city: 'Bengaluru',
      taluka: 'Bengaluru East',
      locality: 'Mahadevapura',
      clusterId: blrEastId,
      exclusivity: 'PREFERRED',
      exclusivityRank: tierRank.PREFERRED,
      qualityScore: 85,
      address: 'Mahadevapura, Bengaluru East Taluk',
    },
  ];

  for (const cityDef of KARNATAKA_CITIES) {
    const hubTaluk = cityDef.talukas[0];
    const hubVillage = hubTaluk?.villages[0];
    const clusterName = cityDef.clusters[0];
    const clusterId = clusterByKey[`${cityDef.city}::${clusterName}`];
    if (!clusterId) continue;

    if (cityDef.city !== 'Bengaluru') {
      partners.push(
        {
          type: 'CLINIC',
          name: `AarogyaOne Clinic ${cityDef.city}`,
          city: cityDef.city,
          taluka: hubTaluk?.name,
          locality: hubVillage,
          clusterId,
          exclusivity: 'STANDARD',
          exclusivityRank: tierRank.STANDARD,
          qualityScore: 75,
          address: hubVillage
            ? `${hubVillage}, ${hubTaluk.name} Taluk, ${cityDef.city}`
            : undefined,
        },
        {
          type: 'LAB',
          name: `${cityDef.city} Diagnostics`,
          city: cityDef.city,
          taluka: hubTaluk?.name,
          locality: hubVillage,
          clusterId,
          exclusivity: 'STANDARD',
          exclusivityRank: tierRank.STANDARD,
          qualityScore: 74,
        },
        {
          type: 'PHARMACY',
          name: `${cityDef.city} Generics Pharmacy`,
          city: cityDef.city,
          taluka: hubTaluk?.name,
          locality: hubVillage,
          clusterId,
          exclusivity: 'STANDARD',
          exclusivityRank: tierRank.STANDARD,
          qualityScore: 73,
        },
      );
    }

    // One sample clinic per taluk (village/locality level)
    for (const taluk of cityDef.talukas) {
      const village = taluk.villages[0];
      const talukClusterId =
        clusterByKey[`${cityDef.city}::${taluk.name} Taluk`] ?? clusterId;
      const name = `PHC ${village} (${taluk.name})`;
      if (partners.some((p) => p.name === name && p.city === cityDef.city)) {
        continue;
      }
      partners.push({
        type: 'CLINIC',
        name,
        city: cityDef.city,
        taluka: taluk.name,
        locality: village,
        clusterId: talukClusterId,
        exclusivity: 'STANDARD',
        exclusivityRank: tierRank.STANDARD,
        qualityScore: 72,
        address: `${village}, ${taluk.name} Taluk, ${cityDef.district}`,
      });

      // Second village sample for denser coverage
      const village2 = taluk.villages[1];
      if (village2) {
        partners.push({
          type: 'CLINIC',
          name: `Clinic ${village2} · ${taluk.name}`,
          city: cityDef.city,
          taluka: taluk.name,
          locality: village2,
          clusterId: talukClusterId,
          exclusivity: 'STANDARD',
          exclusivityRank: tierRank.STANDARD,
          qualityScore: 70,
          address: `${village2}, ${taluk.name} Taluk`,
        });
      }
    }
  }

  const partnerIds: Record<string, string> = {};
  for (const p of partners) {
    const existing = await prisma.partner.findFirst({
      where: { name: p.name, city: p.city },
    });
    if (existing) {
      await prisma.partner.update({
        where: { id: existing.id },
        data: {
          exclusivityRank: p.exclusivityRank,
          qualityScore: p.qualityScore,
          taluka: p.taluka,
          locality: p.locality,
          address: p.address,
          clusterId: p.clusterId,
          status: 'ACTIVE',
          isActive: true,
        },
      });
      partnerIds[p.name] = existing.id;
    } else {
      const created = await prisma.partner.create({
        data: { ...p, status: 'ACTIVE', isActive: true },
      });
      partnerIds[p.name] = created.id;
    }
  }

  const passwordHash = await bcrypt.hash('password123', 10);

  // Clinic portal admin for East Partner Clinic
  await prisma.user.upsert({
    where: { email: 'clinic@east.in' },
    create: {
      email: 'clinic@east.in',
      name: 'East Clinic Admin',
      role: Role.PARTNER_CLINIC,
      passwordHash,
      partnerId: partnerIds['Aarogya Partner Clinic East'],
      city: 'Bengaluru',
    },
    update: {
      passwordHash,
      role: Role.PARTNER_CLINIC,
      partnerId: partnerIds['Aarogya Partner Clinic East'],
    },
  });
  await prisma.partner.update({
    where: { id: partnerIds['Aarogya Partner Clinic East'] },
    data: {
      address: '12, ITPL Main Road, Whitefield, Bengaluru',
      contactPhone: '+918012345678',
      contactEmail: 'clinic@east.in',
      registrationNo: 'KA-CE-2024-1188',
      specialties: [
        'General Practice',
        'Family Medicine',
        'Gynecology & Obstetrics',
        'Pediatrics',
        'Dental',
        'Orthopedics',
        'Dermatology',
        'ENT (Ear, Nose, Throat)',
        'Ophthalmology',
        'Cardiology',
      ],
      description: 'Preferred AarogyaOne cluster clinic — East Bengaluru',
      operatingHours: {
        mon_fri: '09:00–20:00',
        sat: '09:00–14:00',
        sun: 'Closed',
      },
      status: 'ACTIVE',
      isActive: true,
    },
  });
  const staff = [
    {
      email: 'admin@aarogyaone.in',
      name: 'Ops Admin',
      role: Role.OPS_ADMIN,
    },
    {
      email: 'care@aarogyaone.in',
      name: 'Priya Care Manager',
      role: Role.CARE_MANAGER,
    },
    {
      email: 'nurse@aarogyaone.in',
      name: 'Anita Nurse',
      role: Role.NURSE,
    },
    {
      email: 'doctor@aarogyaone.in',
      name: 'Dr. Sharma',
      role: Role.CLINICIAN,
      registrationNo: 'KMC-12345',
    },
    {
      email: 'hr@acme.in',
      name: 'Acme HR',
      role: Role.EMPLOYER_ADMIN,
    },
    {
      email: 'lab@metro.in',
      name: 'Metro Lab Ops',
      role: Role.PARTNER_LAB,
      partnerName: 'Metro Diagnostics',
    },
    {
      email: 'rx@generics.in',
      name: 'Pharmacy Ops',
      role: Role.PARTNER_PHARMACY,
      partnerName: 'Generics First Pharmacy',
    },
  ];

  const employer = await prisma.employer.upsert({
    where: { id: 'seed-employer-acme' },
    create: {
      id: 'seed-employer-acme',
      name: 'Acme India Pvt Ltd',
      city: 'Bengaluru',
      pePmInr: 400,
      gstin: '29AAAAA0000A1Z5',
      contractStart: new Date(),
      ssoEnabled: false,
    },
    update: {},
  });

  for (const s of staff) {
    const partnerId =
      'partnerName' in s && s.partnerName
        ? partnerIds[s.partnerName as string]
        : undefined;
    await prisma.user.upsert({
      where: { email: s.email },
      create: {
        email: s.email,
        name: s.name,
        role: s.role,
        passwordHash,
        partnerId,
        employerId: s.role === Role.EMPLOYER_ADMIN ? employer.id : undefined,
        clinicianProfile:
          s.role === Role.CLINICIAN
            ? {
                create: {
                  registrationNo:
                    'registrationNo' in s && s.registrationNo
                      ? String(s.registrationNo)
                      : 'TMP',
                  specialty: 'General Practice',
                  city: 'Bengaluru',
                  clusterId: blrEastId,
                  partnerId: partnerIds['Aarogya Partner Clinic East'],
                },
              }
            : undefined,
      },
      update: {
        passwordHash,
        role: s.role,
        partnerId,
        employerId: s.role === Role.EMPLOYER_ADMIN ? employer.id : undefined,
      },
    });
    if (s.role === Role.CLINICIAN) {
      await prisma.clinicianProfile.updateMany({
        where: { user: { email: s.email } },
        data: {
          partnerId: partnerIds['Aarogya Partner Clinic East'],
          clusterId: blrEastId,
          registrationNo: 'KMC-12345',
          qualification: 'MBBS, MD (General Medicine)',
          councilName: 'Karnataka Medical Council',
          nmrId: 'NMR-DEMO-0001',
          licenseStatus: 'VERIFIED',
          isPanelActive: true,
          certificateObjectKey: 'seed/dr_sharma_kmc.pdf',
          certificateFileName: 'dr_sharma_kmc.pdf',
          certificateMimeType: 'application/pdf',
          licenseSubmittedAt: new Date(),
          licenseVerifiedAt: new Date(),
          licenseLastCheckedAt: new Date(),
          licenseNotes: 'Seed verified against demo NMR checklist',
        },
      });
      const verified = await prisma.clinicianProfile.findFirst({
        where: { user: { email: s.email } },
      });
      if (verified) {
        await prisma.licenseVerificationEvent.create({
          data: {
            clinicianProfileId: verified.id,
            toStatus: 'VERIFIED',
            action: 'license.seed_verified',
            notes: 'Demo doctor pre-verified for booking flows',
          },
        });
      }
    }
  }

  // Unverified + pending doctors for ops license queue demo
  const pendingDoc = await prisma.user.upsert({
    where: { email: 'doctor.pending@east.in' },
    create: {
      email: 'doctor.pending@east.in',
      name: 'Dr. Pending Review',
      role: Role.CLINICIAN,
      passwordHash,
      partnerId: partnerIds['Aarogya Partner Clinic East'],
      city: 'Bengaluru',
      clinicianProfile: {
        create: {
          registrationNo: 'KMC-99887',
          specialty: 'Pediatrics',
          qualification: 'MBBS, DCH',
          councilName: 'Karnataka Medical Council',
          partnerId: partnerIds['Aarogya Partner Clinic East'],
          city: 'Bengaluru',
          clusterId: blrEastId,
          licenseStatus: 'PENDING_REVIEW',
          isPanelActive: false,
          certificateObjectKey: 'seed/dr_pending_kmc.pdf',
          certificateFileName: 'dr_pending_kmc.pdf',
          certificateMimeType: 'application/pdf',
          licenseSubmittedAt: new Date(),
        },
      },
    },
    update: {
      passwordHash,
      partnerId: partnerIds['Aarogya Partner Clinic East'],
    },
  });
  const pendingProfile = await prisma.clinicianProfile.findUnique({
    where: { userId: pendingDoc.id },
  });
  if (pendingProfile) {
    await prisma.clinicianProfile.update({
      where: { id: pendingProfile.id },
      data: {
        licenseStatus: 'PENDING_REVIEW',
        isPanelActive: false,
        certificateObjectKey: 'seed/dr_pending_kmc.pdf',
        licenseSubmittedAt: new Date(),
      },
    });
    const hasEvent = await prisma.licenseVerificationEvent.findFirst({
      where: {
        clinicianProfileId: pendingProfile.id,
        action: 'license.submit',
      },
    });
    if (!hasEvent) {
      await prisma.licenseVerificationEvent.create({
        data: {
          clinicianProfileId: pendingProfile.id,
          toStatus: 'PENDING_REVIEW',
          action: 'license.submit',
          notes: 'Awaiting NMR / KMC manual check',
        },
      });
    }
  }

  await prisma.employerRosterRow.upsert({
    where: {
      employerId_employeeId: {
        employerId: employer.id,
        employeeId: 'E001',
      },
    },
    create: {
      employerId: employer.id,
      employeeId: 'E001',
      name: 'Ravi Kumar',
      phone: '+919900000001',
      email: 'ravi@acme.in',
      eligible: true,
    },
    update: { eligible: true },
  });

  await prisma.featureFlag.upsert({
    where: { key: 'AI_TRIAGE' },
    create: { key: 'AI_TRIAGE', enabled: true },
    update: { enabled: true },
  });
  await prisma.featureFlag.upsert({
    where: { key: 'MULTI_CITY' },
    create: { key: 'MULTI_CITY', enabled: true },
    update: { enabled: true },
  });
  await prisma.featureFlag.upsert({
    where: { key: 'KARNATAKA_STATEWIDE' },
    create: { key: 'KARNATAKA_STATEWIDE', enabled: true },
    update: { enabled: true },
  });

  // --- Dummy member + membership + clinical demo data ---
  const familyPlan = await prisma.plan.findUniqueOrThrow({
    where: { code: 'FAMILY_CARE' },
  });
  const periodEnd = new Date();
  periodEnd.setMonth(periodEnd.getMonth() + 1);

  const membership = await prisma.membership.upsert({
    where: { id: 'seed-membership-family' },
    create: {
      id: 'seed-membership-family',
      planId: familyPlan.id,
      status: 'ACTIVE',
      seatsUsed: 1,
      currentPeriodStart: new Date(),
      currentPeriodEnd: periodEnd,
      fairUseUsed: 1,
    },
    update: {
      planId: familyPlan.id,
      status: 'ACTIVE',
      currentPeriodEnd: periodEnd,
    },
  });

  const demoMember = await prisma.user.upsert({
    where: { phone: '+919900000001' },
    create: {
      phone: '+919900000001',
      email: 'ravi@acme.in',
      name: 'Ravi Kumar',
      role: Role.MEMBER,
      city: 'Bengaluru',
      memberProfile: {
        create: {
          dateOfBirth: new Date('1990-05-12'),
          gender: 'male',
          bloodGroup: 'B+',
          chronicFlags: ['HYPERTENSION'],
          employerId: employer.id,
          membershipId: membership.id,
          city: 'Bengaluru',
          taluka: 'Bengaluru East',
          locality: 'Whitefield',
          clusterId: blrEastId,
          incentivePoints: 120,
          allergies: {
            create: [
              {
                substance: 'Penicillin',
                reaction: 'Rash',
                severity: 'moderate',
              },
            ],
          },
          conditions: {
            create: [
              {
                code: 'I10',
                display: 'Essential (primary) hypertension',
                clinicalStatus: 'active',
                onsetDate: new Date('2022-01-01'),
              },
            ],
          },
        },
      },
    },
    update: {
      name: 'Ravi Kumar',
      email: 'ravi@acme.in',
      role: Role.MEMBER,
      city: 'Bengaluru',
    },
  });

  const memberProfile = await prisma.memberProfile.upsert({
    where: { userId: demoMember.id },
    create: {
      userId: demoMember.id,
      dateOfBirth: new Date('1990-05-12'),
      gender: 'male',
      bloodGroup: 'B+',
      chronicFlags: ['HYPERTENSION'],
      employerId: employer.id,
      membershipId: membership.id,
      city: 'Bengaluru',
      taluka: 'Bengaluru East',
      locality: 'Whitefield',
      clusterId: blrEastId,
      incentivePoints: 120,
    },
    update: {
      employerId: employer.id,
      membershipId: membership.id,
      taluka: 'Bengaluru East',
      locality: 'Whitefield',
      clusterId: blrEastId,
      chronicFlags: ['HYPERTENSION'],
      incentivePoints: 120,
    },
  });

  const utilCount = await prisma.utilizationEvent.count({
    where: { memberId: memberProfile.id },
  });
  if (utilCount === 0) {
    await prisma.utilizationEvent.createMany({
      data: [
        {
          memberId: memberProfile.id,
          kind: 'teleconsult',
          costInr: 0,
          marginInr: 180,
          city: 'Bengaluru',
        },
        {
          memberId: memberProfile.id,
          kind: 'lab',
          costInr: 450,
          marginInr: 90,
          city: 'Bengaluru',
        },
        {
          memberId: memberProfile.id,
          kind: 'pharmacy',
          costInr: 220,
          marginInr: 40,
          city: 'Bengaluru',
        },
      ],
    });
  }

  const invCount = await prisma.employerInvoice.count({
    where: { employerId: employer.id },
  });
  if (invCount === 0) {
    const start = new Date();
    start.setDate(1);
    const end = new Date(start);
    end.setMonth(end.getMonth() + 1);
    await prisma.employerInvoice.create({
      data: {
        employerId: employer.id,
        periodStart: start,
        periodEnd: end,
        seatCount: 1,
        amountInr: 400,
        status: 'ISSUED',
      },
    });
  }

  const obsCount = await prisma.observation.count({
    where: { memberId: memberProfile.id },
  });
  if (obsCount === 0) {
    const daysAgo = (n: number) => new Date(Date.now() - n * 86400000);
    await prisma.observation.createMany({
      data: [
        {
          memberId: memberProfile.id,
          code: 'bp_systolic',
          value: '128',
          unit: 'mmHg',
          recordedAt: daysAgo(1),
          source: 'member',
        },
        {
          memberId: memberProfile.id,
          code: 'bp_diastolic',
          value: '82',
          unit: 'mmHg',
          recordedAt: daysAgo(1),
          source: 'member',
        },
        {
          memberId: memberProfile.id,
          code: 'glucose_fasting',
          value: '104',
          unit: 'mg/dL',
          recordedAt: daysAgo(3),
          source: 'member',
        },
        {
          memberId: memberProfile.id,
          code: 'hba1c',
          value: '5.9',
          unit: '%',
          recordedAt: daysAgo(30),
          source: 'lab',
        },
        {
          memberId: memberProfile.id,
          code: 'total_cholesterol',
          value: '188',
          unit: 'mg/dL',
          recordedAt: daysAgo(30),
          source: 'lab',
        },
        {
          memberId: memberProfile.id,
          code: 'ldl',
          value: '112',
          unit: 'mg/dL',
          recordedAt: daysAgo(30),
          source: 'lab',
        },
        {
          memberId: memberProfile.id,
          code: 'hdl',
          value: '44',
          unit: 'mg/dL',
          recordedAt: daysAgo(30),
          source: 'lab',
        },
        {
          memberId: memberProfile.id,
          code: 'weight',
          value: '74',
          unit: 'kg',
          recordedAt: daysAgo(2),
          source: 'member',
        },
        {
          memberId: memberProfile.id,
          code: 'height',
          value: '172',
          unit: 'cm',
          recordedAt: daysAgo(60),
          source: 'member',
        },
        {
          memberId: memberProfile.id,
          code: 'bmi',
          value: '25.0',
          unit: 'kg/m²',
          recordedAt: daysAgo(2),
          source: 'member',
        },
        {
          memberId: memberProfile.id,
          code: 'heart_rate',
          value: '76',
          unit: 'bpm',
          recordedAt: daysAgo(1),
          source: 'member',
        },
        {
          memberId: memberProfile.id,
          code: 'spo2',
          value: '98',
          unit: '%',
          recordedAt: daysAgo(1),
          source: 'member',
        },
      ],
    });
  }

  const carePlanCount = await prisma.carePlan.count({
    where: { memberId: memberProfile.id },
  });
  if (carePlanCount === 0) {
    const careMgr = await prisma.user.findUnique({
      where: { email: 'care@aarogyaone.in' },
    });
    await prisma.carePlan.create({
      data: {
        memberId: memberProfile.id,
        protocolCode: 'HYPERTENSION',
        goalsJson: { bp: '<140/90 mmHg' },
        tasks: {
          create: [
            {
              memberId: memberProfile.id,
              title: 'Home BP log 3x/week',
              assigneeId: careMgr?.id,
              dueAt: new Date(Date.now() + 3 * 86400000),
            },
            {
              memberId: memberProfile.id,
              title: 'Medication adherence check',
              assigneeId: careMgr?.id,
              dueAt: new Date(Date.now() + 7 * 86400000),
            },
          ],
        },
      },
    });
  }

  const labPartnerId = partnerIds['Metro Diagnostics'];
  const rxPartnerId = partnerIds['Generics First Pharmacy'];
  if (
    labPartnerId &&
    (await prisma.labOrder.count({ where: { memberId: memberProfile.id } })) === 0
  ) {
    await prisma.labOrder.create({
      data: {
        memberId: memberProfile.id,
        partnerId: labPartnerId,
        tests: ['Lipid panel', 'HbA1c'],
        status: 'IN_PROGRESS',
      },
    });
  }
  if (
    rxPartnerId &&
    (await prisma.pharmacyOrder.count({ where: { memberId: memberProfile.id } })) ===
      0
  ) {
    const med = await prisma.medicationRequest.create({
      data: {
        memberId: memberProfile.id,
        drugName: 'Amlodipine',
        dose: '5mg',
        frequency: 'OD',
        durationDays: 30,
        status: 'SUBMITTED',
      },
    });
    await prisma.pharmacyOrder.create({
      data: {
        memberId: memberProfile.id,
        partnerId: rxPartnerId,
        medicationRequestId: med.id,
        status: 'ACCEPTED',
      },
    });
  }

  const doctor = await prisma.user.findUnique({
    where: { email: 'doctor@aarogyaone.in' },
    include: { clinicianProfile: true },
  });
  if (doctor?.clinicianProfile) {
    const existingSlots = await prisma.availabilitySlot.count({
      where: { clinicianId: doctor.clinicianProfile.id },
    });
    if (existingSlots < 6) {
      const base = new Date();
      base.setHours(10, 0, 0, 0);
      base.setDate(base.getDate() + 1);
      for (let i = 0; i < 6; i++) {
        const startsAt = new Date(base.getTime() + i * 30 * 60 * 1000);
        const endsAt = new Date(startsAt.getTime() + 30 * 60 * 1000);
        await prisma.availabilitySlot.create({
          data: {
            clinicianId: doctor.clinicianProfile.id,
            startsAt,
            endsAt,
            isBooked: false,
          },
        });
      }
    }
  }

  // Frequent specialty panel doctors (verified) + open slots
  const specialtyPanel: {
    email: string;
    name: string;
    specialty: string;
    registrationNo: string;
    qualification: string;
    hour: number;
  }[] = [
    {
      email: 'gynae@east.in',
      name: 'Dr. Meera Reddy',
      specialty: 'Gynecology & Obstetrics',
      registrationNo: 'KMC-22001',
      qualification: 'MBBS, MS (OBG)',
      hour: 11,
    },
    {
      email: 'dental@east.in',
      name: 'Dr. Arjun Patel',
      specialty: 'Dental',
      registrationNo: 'KDC-11022',
      qualification: 'BDS, MDS',
      hour: 12,
    },
    {
      email: 'pedia@east.in',
      name: 'Dr. Kavitha Nair',
      specialty: 'Pediatrics',
      registrationNo: 'KMC-33011',
      qualification: 'MBBS, MD (Pediatrics)',
      hour: 13,
    },
    {
      email: 'ortho@east.in',
      name: 'Dr. Suresh Rao',
      specialty: 'Orthopedics',
      registrationNo: 'KMC-44021',
      qualification: 'MBBS, MS (Ortho)',
      hour: 14,
    },
    {
      email: 'derm@east.in',
      name: 'Dr. Nisha Kulkarni',
      specialty: 'Dermatology',
      registrationNo: 'KMC-55031',
      qualification: 'MBBS, MD (Dermatology)',
      hour: 15,
    },
    {
      email: 'ent@east.in',
      name: 'Dr. Vikram Hegde',
      specialty: 'ENT (Ear, Nose, Throat)',
      registrationNo: 'KMC-66041',
      qualification: 'MBBS, MS (ENT)',
      hour: 16,
    },
    {
      email: 'eye@east.in',
      name: 'Dr. Anitha Joshi',
      specialty: 'Ophthalmology',
      registrationNo: 'KMC-77051',
      qualification: 'MBBS, MS (Ophthalmology)',
      hour: 17,
    },
    {
      email: 'cardio@east.in',
      name: 'Dr. Ramesh Iyer',
      specialty: 'Cardiology',
      registrationNo: 'KMC-88061',
      qualification: 'MBBS, DM (Cardiology)',
      hour: 18,
    },
  ];

  for (const [idx, d] of specialtyPanel.entries()) {
    const user = await prisma.user.upsert({
      where: { email: d.email },
      create: {
        email: d.email,
        name: d.name,
        role: Role.CLINICIAN,
        passwordHash,
        partnerId: partnerIds['Aarogya Partner Clinic East'],
        city: 'Bengaluru',
        clinicianProfile: {
          create: {
            registrationNo: d.registrationNo,
            specialty: d.specialty,
            qualification: d.qualification,
            councilName: 'Karnataka Medical Council',
            partnerId: partnerIds['Aarogya Partner Clinic East'],
            city: 'Bengaluru',
            clusterId: blrEastId,
            licenseStatus: 'VERIFIED',
            isPanelActive: true,
            certificateObjectKey: `seed/${d.email.split('@')[0]}_license.pdf`,
            certificateFileName: `${d.email.split('@')[0]}_license.pdf`,
            certificateMimeType: 'application/pdf',
            licenseSubmittedAt: new Date(),
            licenseVerifiedAt: new Date(),
            licenseNotes: `Seed verified ${d.specialty} panel doctor`,
          },
        },
      },
      update: {
        passwordHash,
        name: d.name,
        partnerId: partnerIds['Aarogya Partner Clinic East'],
      },
    });
    await prisma.clinicianProfile.updateMany({
      where: { userId: user.id },
      data: {
        specialty: d.specialty,
        qualification: d.qualification,
        registrationNo: d.registrationNo,
        licenseStatus: 'VERIFIED',
        isPanelActive: true,
        partnerId: partnerIds['Aarogya Partner Clinic East'],
        clusterId: blrEastId,
      },
    });
    const profile = await prisma.clinicianProfile.findUnique({
      where: { userId: user.id },
    });
    if (!profile) continue;
    const slotCount = await prisma.availabilitySlot.count({
      where: { clinicianId: profile.id, isBooked: false, startsAt: { gte: new Date() } },
    });
    if (slotCount < 3) {
      const base = new Date();
      base.setDate(base.getDate() + 1);
      base.setHours(d.hour, (idx % 2) * 15, 0, 0);
      for (let i = 0; i < 3; i++) {
        const startsAt = new Date(base.getTime() + i * 30 * 60 * 1000);
        const endsAt = new Date(startsAt.getTime() + 30 * 60 * 1000);
        await prisma.availabilitySlot.create({
          data: {
            clinicianId: profile.id,
            startsAt,
            endsAt,
            isBooked: false,
          },
        });
      }
    }
  }

  // --- Senior Care (60+) + caregiver mode demo ---
  const seniorPlan = await prisma.plan.findUniqueOrThrow({
    where: { code: 'SENIOR_CARE' },
  });
  const seniorMembership = await prisma.membership.upsert({
    where: { id: 'seed-membership-senior' },
    create: {
      id: 'seed-membership-senior',
      planId: seniorPlan.id,
      status: 'ACTIVE',
      seatsUsed: 1,
      currentPeriodStart: new Date(),
      currentPeriodEnd: periodEnd,
      fairUseUsed: 0,
    },
    update: {
      planId: seniorPlan.id,
      status: 'ACTIVE',
      currentPeriodEnd: periodEnd,
    },
  });

  const seniorUser = await prisma.user.upsert({
    where: { phone: '+919900000060' },
    create: {
      phone: '+919900000060',
      name: 'Lakshmi Iyer',
      role: Role.MEMBER,
      city: 'Bengaluru',
      memberProfile: {
        create: {
          dateOfBirth: new Date('1958-03-21'),
          gender: 'female',
          bloodGroup: 'O+',
          chronicFlags: ['HYPERTENSION', 'FALLS_PREVENTION', 'POLYPHARMACY'],
          membershipId: seniorMembership.id,
          city: 'Bengaluru',
          taluka: 'Bengaluru South',
          locality: 'Jayanagar',
          clusterId: blrSouthId,
          guardianUserId: demoMember.id,
          relationshipToGuardian: 'parent',
        },
      },
    },
    update: {
      name: 'Lakshmi Iyer',
      role: Role.MEMBER,
      city: 'Bengaluru',
    },
  });

  const seniorProfile = await prisma.memberProfile.upsert({
    where: { userId: seniorUser.id },
    create: {
      userId: seniorUser.id,
      dateOfBirth: new Date('1958-03-21'),
      gender: 'female',
      bloodGroup: 'O+',
      chronicFlags: ['HYPERTENSION', 'FALLS_PREVENTION', 'POLYPHARMACY'],
      membershipId: seniorMembership.id,
      city: 'Bengaluru',
      taluka: 'Bengaluru South',
      locality: 'Jayanagar',
      clusterId: blrSouthId,
      guardianUserId: demoMember.id,
      relationshipToGuardian: 'parent',
    },
    update: {
      dateOfBirth: new Date('1958-03-21'),
      membershipId: seniorMembership.id,
      chronicFlags: ['HYPERTENSION', 'FALLS_PREVENTION', 'POLYPHARMACY'],
      guardianUserId: demoMember.id,
      relationshipToGuardian: 'parent',
    },
  });

  await prisma.caregiverLink.upsert({
    where: {
      caregiverUserId_seniorMemberId: {
        caregiverUserId: demoMember.id,
        seniorMemberId: seniorProfile.id,
      },
    },
    create: {
      caregiverUserId: demoMember.id,
      seniorMemberId: seniorProfile.id,
      relationship: 'child',
      status: 'ACTIVE',
      canBook: true,
      canManageCare: true,
      canViewRecords: true,
      invitedByUserId: demoMember.id,
      acceptedAt: new Date(),
    },
    update: {
      status: 'ACTIVE',
      canBook: true,
      canManageCare: true,
      canViewRecords: true,
      acceptedAt: new Date(),
    },
  });

  const nurseUser = await prisma.user.findUnique({
    where: { email: 'nurse@aarogyaone.in' },
  });
  const homeVisitCount = await prisma.homeNurseVisit.count({
    where: { memberId: seniorProfile.id },
  });
  if (homeVisitCount === 0) {
    await prisma.homeNurseVisit.create({
      data: {
        memberId: seniorProfile.id,
        requestedByUserId: demoMember.id,
        nurseId: nurseUser?.id,
        serviceType: 'ELDER_ASSESSMENT',
        status: nurseUser ? 'ASSIGNED' : 'REQUESTED',
        reason: 'Weekly elder check — BP, glucose, fall-risk walk-through',
        addressLine: '12, 4th Main, Jayanagar 4th Block',
        city: 'Bengaluru',
        taluka: 'Bengaluru South',
        locality: 'Jayanagar',
        preferredAt: new Date(Date.now() + 3 * 3600_000),
        scheduledAt: new Date(Date.now() + 3 * 3600_000),
        assignedAt: nurseUser ? new Date() : undefined,
        coveredByPlan: true,
        feeInr: 0,
        copayInr: 0,
      },
    });
    await prisma.homeNurseVisit.create({
      data: {
        memberId: seniorProfile.id,
        requestedByUserId: seniorUser.id,
        serviceType: 'INJECTION',
        status: 'REQUESTED',
        reason: 'B12 injection as advised by GP',
        addressLine: '12, 4th Main, Jayanagar 4th Block',
        city: 'Bengaluru',
        taluka: 'Bengaluru South',
        locality: 'Jayanagar',
        preferredAt: new Date(Date.now() + 26 * 3600_000),
        coveredByPlan: true,
        feeInr: 0,
        copayInr: 0,
      },
    });
  }

  const seniorCareCount = await prisma.carePlan.count({
    where: {
      memberId: seniorProfile.id,
      protocolCode: { in: ['FALLS_PREVENTION', 'POLYPHARMACY', 'COGNITION_SCREEN'] },
    },
  });
  if (seniorCareCount === 0) {
    const careMgr = await prisma.user.findUnique({
      where: { email: 'care@aarogyaone.in' },
    });
    for (const [protocolCode, goals, title] of [
      [
        'FALLS_PREVENTION',
        { fallRisk: 'Monitored', homeSafety: 'Pending checklist' },
        'Home hazard checklist with caregiver',
      ],
      [
        'POLYPHARMACY',
        { medList: 'Reconcile monthly' },
        'Full medication + OTC reconciliation',
      ],
      [
        'COGNITION_SCREEN',
        { screen: 'Baseline due' },
        'Brief cognitive screen (GP / care manager)',
      ],
    ] as const) {
      await prisma.carePlan.create({
        data: {
          memberId: seniorProfile.id,
          protocolCode,
          goalsJson: goals,
          tasks: {
            create: [
              {
                memberId: seniorProfile.id,
                title,
                assigneeId: careMgr?.id,
                dueAt: new Date(Date.now() + 5 * 86400000),
              },
            ],
          },
        },
      });
    }
  }

  // --- Maternity & newborn care demo ---
  const maternityPlan = await prisma.plan.findUniqueOrThrow({
    where: { code: 'MATERNITY_CARE' },
  });
  const maternityMembership = await prisma.membership.upsert({
    where: { id: 'seed-membership-maternity' },
    create: {
      id: 'seed-membership-maternity',
      planId: maternityPlan.id,
      status: 'ACTIVE',
      seatsUsed: 1,
      currentPeriodStart: new Date(),
      currentPeriodEnd: periodEnd,
      fairUseUsed: 0,
    },
    update: {
      planId: maternityPlan.id,
      status: 'ACTIVE',
      currentPeriodEnd: periodEnd,
    },
  });

  const motherUser = await prisma.user.upsert({
    where: { phone: '+919900000091' },
    create: {
      phone: '+919900000091',
      name: 'Ananya Sharma',
      role: Role.MEMBER,
      city: 'Bengaluru',
      memberProfile: {
        create: {
          dateOfBirth: new Date('1996-08-14'),
          gender: 'female',
          bloodGroup: 'A+',
          chronicFlags: ['PREGNANCY_ANTENATAL', 'NEWBORN_CARE'],
          membershipId: maternityMembership.id,
          city: 'Bengaluru',
          taluka: 'Bengaluru East',
          locality: 'Whitefield',
          clusterId: blrEastId,
        },
      },
    },
    update: {
      name: 'Ananya Sharma',
      role: Role.MEMBER,
      city: 'Bengaluru',
    },
  });

  const motherProfile = await prisma.memberProfile.upsert({
    where: { userId: motherUser.id },
    create: {
      userId: motherUser.id,
      dateOfBirth: new Date('1996-08-14'),
      gender: 'female',
      bloodGroup: 'A+',
      chronicFlags: ['PREGNANCY_ANTENATAL', 'NEWBORN_CARE'],
      membershipId: maternityMembership.id,
      city: 'Bengaluru',
      taluka: 'Bengaluru East',
      locality: 'Whitefield',
      clusterId: blrEastId,
    },
    update: {
      membershipId: maternityMembership.id,
      chronicFlags: ['PREGNANCY_ANTENATAL', 'NEWBORN_CARE'],
      locality: 'Whitefield',
    },
  });

  const maternityCareCount = await prisma.carePlan.count({
    where: {
      memberId: motherProfile.id,
      protocolCode: { in: ['PREGNANCY_ANTENATAL', 'PREGNANCY_POSTNATAL', 'NEWBORN_CARE'] },
    },
  });
  if (maternityCareCount === 0) {
    const careMgr = await prisma.user.findUnique({
      where: { email: 'care@aarogyaone.in' },
    });
    for (const [protocolCode, goals, title] of [
      [
        'PREGNANCY_ANTENATAL',
        { ancVisits: 'On schedule', dangerSigns: 'Educated' },
        'BP, weight, urine protein home check plan',
      ],
      [
        'NEWBORN_CARE',
        { feeding: 'Latch coaching', weight: 'Track weekly' },
        'Newborn weight, temperature, colour check',
      ],
    ] as const) {
      await prisma.carePlan.create({
        data: {
          memberId: motherProfile.id,
          protocolCode,
          goalsJson: goals,
          tasks: {
            create: [
              {
                memberId: motherProfile.id,
                title,
                assigneeId: careMgr?.id,
                dueAt: new Date(Date.now() + 4 * 86400000),
              },
            ],
          },
        },
      });
    }
  }

  const maternityVisitCount = await prisma.homeNurseVisit.count({
    where: { memberId: motherProfile.id },
  });
  if (maternityVisitCount === 0) {
    await prisma.homeNurseVisit.create({
      data: {
        memberId: motherProfile.id,
        requestedByUserId: motherUser.id,
        nurseId: nurseUser?.id,
        serviceType: 'ANTENATAL_CHECK',
        status: nurseUser ? 'ASSIGNED' : 'REQUESTED',
        reason: '28-week antenatal home check — BP, fetal movements counselling',
        addressLine: '88, Hope Farm Junction, Whitefield',
        city: 'Bengaluru',
        taluka: 'Bengaluru East',
        locality: 'Whitefield',
        preferredAt: new Date(Date.now() + 5 * 3600_000),
        scheduledAt: new Date(Date.now() + 5 * 3600_000),
        assignedAt: nurseUser ? new Date() : undefined,
        coveredByPlan: true,
        feeInr: 0,
        copayInr: 0,
      },
    });
    await prisma.homeNurseVisit.create({
      data: {
        memberId: motherProfile.id,
        requestedByUserId: motherUser.id,
        serviceType: 'NEWBORN_CARE_VISIT',
        status: 'REQUESTED',
        reason: 'Newborn day-5 care — weight, cord, breastfeeding support',
        addressLine: '88, Hope Farm Junction, Whitefield',
        city: 'Bengaluru',
        taluka: 'Bengaluru East',
        locality: 'Whitefield',
        preferredAt: new Date(Date.now() + 48 * 3600_000),
        coveredByPlan: true,
        feeInr: 0,
        copayInr: 0,
      },
    });
  }

  const kaCities = await prisma.networkCluster.findMany({
    distinct: ['city'],
    select: { city: true },
  });
  // eslint-disable-next-line no-console
  console.log('Seed complete. Staff password: password123');
  // eslint-disable-next-line no-console
  console.log('Demo member phone: +919900000001 (Family Care ACTIVE)');
  // eslint-disable-next-line no-console
  console.log(
    'Senior demo: +919900000060 Lakshmi Iyer (Senior Care) — caregiver is Ravi (+919900000001)',
  );
  // eslint-disable-next-line no-console
  console.log(
    'Home nursing: nurse@aarogyaone.in — claim/complete visits in Care Console',
  );
  // eslint-disable-next-line no-console
  console.log(
    'Maternity demo: +919900000091 Ananya Sharma (Maternity & Newborn Care)',
  );
  // eslint-disable-next-line no-console
  const withLocality = partners.filter((p) => p.locality).length;
  console.log(
    `Karnataka coverage: ${kaCities.length} cities, ${Object.keys(clusterByKey).length} clusters (city+taluk), ${partners.length} partners (${withLocality} with village/locality)`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
