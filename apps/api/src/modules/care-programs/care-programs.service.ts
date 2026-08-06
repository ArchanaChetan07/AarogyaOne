import { Injectable, NotFoundException } from '@nestjs/common';
import {
  CARE_PROTOCOLS,
  CHRONIC_PROTOCOLS,
  GERIATRIC_PROTOCOL_LABELS,
  GERIATRIC_PROTOCOLS,
  MATERNITY_PROTOCOL_LABELS,
  MATERNITY_PROTOCOLS,
} from '@aarogyaone/domain';
import { PrismaService } from '../../prisma/prisma.service';

const PROTOCOL_TEMPLATES: Record<
  string,
  {
    goals: Record<string, string>;
    tasks: string[];
    category: 'chronic' | 'geriatric' | 'maternity';
  }
> = {
  DIABETES_T2: {
    category: 'chronic',
    goals: { hba1c: '<7%', fastingGlucose: '80-130 mg/dL' },
    tasks: [
      'Log fasting glucose 3x/week',
      'Medication adherence check',
      'Foot exam reminder',
      'Diet counseling follow-up',
    ],
  },
  HYPERTENSION: {
    category: 'chronic',
    goals: { bp: '<140/90 mmHg' },
    tasks: [
      'Home BP log 3x/week',
      'Salt reduction coaching',
      'Medication adherence check',
      'Clinic BP verification',
    ],
  },
  FALLS_PREVENTION: {
    category: 'geriatric',
    goals: {
      fallRisk: 'Low / monitored',
      homeSafety: 'Hazards reviewed',
      strength: 'Balance exercises weekly',
    },
    tasks: [
      'Timed Up-and-Go / fall-risk screen',
      'Home hazard checklist with caregiver',
      'Review walking aid / footwear',
      'Vitamin D / bone health discussion',
      'Physio / balance exercise plan',
    ],
  },
  POLYPHARMACY: {
    category: 'geriatric',
    goals: {
      medList: 'Reconciled monthly',
      highRiskMeds: 'Beers/STOPP flagged',
      adherence: 'Simplified regimen',
    },
    tasks: [
      'Full medication + OTC reconciliation',
      'Flag duplicate / interacting drugs',
      'Deprescribe candidate review with GP',
      'Pill-box / WhatsApp reminder setup',
      'Caregiver teach-back on timing',
    ],
  },
  COGNITION_SCREEN: {
    category: 'geriatric',
    goals: {
      screen: 'Baseline cognitive screen done',
      redFlags: 'Safety concerns escalated',
      caregiverSupport: 'Linked caregiver briefed',
    },
    tasks: [
      'Brief cognitive screen (GP / care manager)',
      'ADLs / IADLs functional check',
      'Depression / sleep screen',
      'Caregiver observation checklist',
      'Safety plan (meds, cooking, wandering)',
    ],
  },
  PREGNANCY_ANTENATAL: {
    category: 'maternity',
    goals: {
      ancVisits: 'On schedule (WHO/GOI ANC)',
      bpSugar: 'BP & glucose monitored',
      dangerSigns: 'Mother knows red flags',
      nutrition: 'Iron / calcium / diet plan',
    },
    tasks: [
      'Confirm LMP / EDD and trimester plan',
      'BP, weight, urine protein home check plan',
      'Iron–folic acid & calcium adherence',
      'TT / Td vaccine status review',
      'Danger-sign education (bleeding, headache, reduced movements)',
      'Schedule next ANC / lab panel',
    ],
  },
  PREGNANCY_POSTNATAL: {
    category: 'maternity',
    goals: {
      motherRecovery: 'Wound / lochia / mood monitored',
      breastfeeding: 'Latch established',
      familyPlanning: 'Counselled',
      dangerSigns: 'PNC red flags known',
    },
    tasks: [
      'Day-3 / day-7 postnatal mother check',
      'Perineal / C-section wound review',
      'Breastfeeding & engorgement support',
      'Postpartum mood / rest screen',
      'Contraception counselling',
      'BP / anemia follow-up if indicated',
    ],
  },
  NEWBORN_CARE: {
    category: 'maternity',
    goals: {
      feeding: 'Exclusive breastfeeding support',
      weight: 'Weight gain on track',
      cord: 'Cord stump healing',
      vaccines: 'Birth dose / schedule explained',
      dangerSigns: 'Family knows newborn red flags',
    },
    tasks: [
      'Newborn weight, temperature, colour check',
      'Feeding observation & latch coaching',
      'Umbilical cord care teaching',
      'Jaundice observation guide for family',
      'Immunization schedule & next visit',
      'Danger signs: poor feeding, lethargy, fever, fast breathing',
    ],
  },
};

@Injectable()
export class CareProgramsService {
  constructor(private readonly prisma: PrismaService) {}

  listProtocols() {
    return CARE_PROTOCOLS.map((code) => {
      const template = PROTOCOL_TEMPLATES[code];
      const geriatricLabel =
        (GERIATRIC_PROTOCOLS as readonly string[]).includes(code)
          ? GERIATRIC_PROTOCOL_LABELS[code as keyof typeof GERIATRIC_PROTOCOL_LABELS]
          : undefined;
      const maternityLabel =
        (MATERNITY_PROTOCOLS as readonly string[]).includes(code)
          ? MATERNITY_PROTOCOL_LABELS[code as keyof typeof MATERNITY_PROTOCOL_LABELS]
          : undefined;
      return {
        code,
        label: maternityLabel ?? geriatricLabel ?? code.replace(/_/g, ' '),
        ...(template ?? { category: 'chronic' as const, goals: {}, tasks: [] }),
      };
    });
  }

  async enroll(userId: string, protocolCode: string, assigneeId?: string) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!member) throw new NotFoundException('Member not found');
    return this.enrollForMember(member.id, protocolCode, assigneeId);
  }

  async enrollForMember(
    memberId: string,
    protocolCode: string,
    assigneeId?: string,
  ) {
    if (!PROTOCOL_TEMPLATES[protocolCode]) {
      throw new NotFoundException('Unknown protocol');
    }
    const member = await this.prisma.memberProfile.findUnique({
      where: { id: memberId },
    });
    if (!member) throw new NotFoundException('Member not found');

    const template = PROTOCOL_TEMPLATES[protocolCode];
    const plan = await this.prisma.carePlan.create({
      data: {
        memberId: member.id,
        protocolCode,
        goalsJson: template.goals,
        tasks: {
          create: template.tasks.map((title, idx) => ({
            memberId: member.id,
            title,
            assigneeId,
            dueAt: new Date(Date.now() + (idx + 1) * 7 * 86400000),
          })),
        },
      },
      include: { tasks: true },
    });

    if (!member.chronicFlags.includes(protocolCode)) {
      await this.prisma.memberProfile.update({
        where: { id: member.id },
        data: { chronicFlags: { push: protocolCode } },
      });
    }

    return plan;
  }

  async caseload(assigneeId: string) {
    return this.prisma.careTask.findMany({
      where: {
        assigneeId,
        status: { in: ['OPEN', 'IN_PROGRESS'] },
      },
      include: {
        member: { include: { user: true } },
        carePlan: true,
      },
      orderBy: { dueAt: 'asc' },
    });
  }

  async completeTask(taskId: string) {
    return this.prisma.careTask.update({
      where: { id: taskId },
      data: { status: 'DONE' },
    });
  }

  async adherenceScore(carePlanId: string) {
    const tasks = await this.prisma.careTask.findMany({
      where: { carePlanId },
    });
    if (!tasks.length) return 0;
    const done = tasks.filter((t) => t.status === 'DONE').length;
    const score = Math.round((done / tasks.length) * 100);
    const plan = await this.prisma.carePlan.update({
      where: { id: carePlanId },
      data: { adherenceScore: score },
    });
    const risk = score < 50 ? 'high' : score < 80 ? 'medium' : 'low';

    if (score >= 80) {
      const already = await this.prisma.incentiveLedger.findFirst({
        where: {
          memberId: plan.memberId,
          reason: `adherence_${carePlanId}_80`,
        },
      });
      if (!already) {
        const points = 50;
        await this.prisma.incentiveLedger.create({
          data: {
            memberId: plan.memberId,
            points,
            reason: `adherence_${carePlanId}_80`,
          },
        });
        await this.prisma.memberProfile.update({
          where: { id: plan.memberId },
          data: { incentivePoints: { increment: points } },
        });
      }
    }

    return { carePlanId, adherenceScore: score, risk };
  }

  async awardIncentive(memberId: string, points: number, reason: string) {
    await this.prisma.incentiveLedger.create({
      data: { memberId, points, reason },
    });
    return this.prisma.memberProfile.update({
      where: { id: memberId },
      data: { incentivePoints: { increment: points } },
    });
  }

  async memberPlans(userId: string) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!member) return [];
    return this.prisma.carePlan.findMany({
      where: { memberId: member.id },
      include: { tasks: true },
    });
  }

  /** Exposed for catalog / admin */
  chronicCodes() {
    return CHRONIC_PROTOCOLS;
  }

  geriatricCodes() {
    return GERIATRIC_PROTOCOLS;
  }

  maternityCodes() {
    return MATERNITY_PROTOCOLS;
  }
}
