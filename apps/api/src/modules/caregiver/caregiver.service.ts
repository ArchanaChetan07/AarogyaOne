import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CaregiverLinkStatus, PlanCode } from '@prisma/client';
import { ComplianceService } from '../compliance/compliance.service';
import { CareProgramsService } from '../care-programs/care-programs.service';
import { HomeNursingService } from '../home-nursing/home-nursing.service';
import { MembershipService } from '../membership/membership.service';
import { SchedulingService } from '../scheduling/scheduling.service';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CaregiverService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
    private readonly care: CareProgramsService,
    private readonly membership: MembershipService,
    private readonly scheduling: SchedulingService,
    private readonly homeNursing: HomeNursingService,
  ) {}

  async invite(
    caregiverUserId: string,
    seniorPhone: string,
    relationship = 'child',
  ) {
    const seniorUser = await this.prisma.user.findUnique({
      where: { phone: seniorPhone },
      include: { memberProfile: true },
    });
    if (!seniorUser?.memberProfile) {
      throw new NotFoundException(
        'Senior member not found — ask them to sign up with this phone first',
      );
    }
    if (seniorUser.id === caregiverUserId) {
      throw new BadRequestException('Cannot caregiver-link yourself');
    }

    const existing = await this.prisma.caregiverLink.findUnique({
      where: {
        caregiverUserId_seniorMemberId: {
          caregiverUserId,
          seniorMemberId: seniorUser.memberProfile.id,
        },
      },
    });

    // Never demote an already-active link (re-invite is a no-op preserve).
    const link = existing?.status === CaregiverLinkStatus.ACTIVE
      ? await this.prisma.caregiverLink.update({
          where: { id: existing.id },
          data: { relationship },
          include: {
            senior: {
              include: { user: { select: { id: true, name: true, phone: true } } },
            },
          },
        })
      : await this.prisma.caregiverLink.upsert({
          where: {
            caregiverUserId_seniorMemberId: {
              caregiverUserId,
              seniorMemberId: seniorUser.memberProfile.id,
            },
          },
          create: {
            caregiverUserId,
            seniorMemberId: seniorUser.memberProfile.id,
            relationship,
            status: CaregiverLinkStatus.PENDING,
            invitedByUserId: caregiverUserId,
          },
          update: {
            relationship,
            status: CaregiverLinkStatus.PENDING,
            acceptedAt: null,
          },
          include: {
            senior: {
              include: { user: { select: { id: true, name: true, phone: true } } },
            },
          },
        });

    await this.compliance.audit({
      actorId: caregiverUserId,
      action: 'caregiver.invite',
      resource: 'CaregiverLink',
      resourceId: link.id,
      phi: false,
      metadata: {
        seniorPhone,
        relationship,
        preservedActive: existing?.status === CaregiverLinkStatus.ACTIVE,
      },
    });

    return link;
  }

  /** Senior accepts a pending caregiver invite */
  async accept(seniorUserId: string, linkId: string) {
    const senior = await this.prisma.memberProfile.findUnique({
      where: { userId: seniorUserId },
    });
    if (!senior) throw new NotFoundException('Member profile required');

    const link = await this.prisma.caregiverLink.findUnique({ where: { id: linkId } });
    if (!link || link.seniorMemberId !== senior.id) {
      throw new ForbiddenException('Not your caregiver invite');
    }
    if (link.status === CaregiverLinkStatus.REVOKED) {
      throw new BadRequestException('Invite was revoked');
    }

    const updated = await this.prisma.caregiverLink.update({
      where: { id: linkId },
      data: {
        status: CaregiverLinkStatus.ACTIVE,
        acceptedAt: new Date(),
      },
      include: {
        caregiver: { select: { id: true, name: true, phone: true, email: true } },
        senior: { include: { user: { select: { name: true, phone: true } } } },
      },
    });

    await this.compliance.audit({
      actorId: seniorUserId,
      action: 'caregiver.accept',
      resource: 'CaregiverLink',
      resourceId: linkId,
      phi: false,
    });

    return updated;
  }

  async revoke(actorId: string, linkId: string) {
    const link = await this.prisma.caregiverLink.findUnique({
      where: { id: linkId },
      include: { senior: true },
    });
    if (!link) throw new NotFoundException('Link not found');
    const isSenior = link.senior.userId === actorId;
    const isCaregiver = link.caregiverUserId === actorId;
    if (!isSenior && !isCaregiver) {
      throw new ForbiddenException('Not a party to this link');
    }

    const updated = await this.prisma.caregiverLink.update({
      where: { id: linkId },
      data: { status: CaregiverLinkStatus.REVOKED },
    });
    await this.compliance.audit({
      actorId,
      action: 'caregiver.revoke',
      resource: 'CaregiverLink',
      resourceId: linkId,
    });
    return updated;
  }

  listAsCaregiver(caregiverUserId: string) {
    return this.prisma.caregiverLink.findMany({
      where: {
        caregiverUserId,
        status: { in: [CaregiverLinkStatus.PENDING, CaregiverLinkStatus.ACTIVE] },
      },
      include: {
        senior: {
          include: {
            user: { select: { id: true, name: true, phone: true } },
            membership: { include: { plan: true } },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  listAsSenior(seniorUserId: string) {
    return this.prisma.memberProfile
      .findUnique({ where: { userId: seniorUserId } })
      .then((m) => {
        if (!m) return [];
        return this.prisma.caregiverLink.findMany({
          where: {
            seniorMemberId: m.id,
            status: { in: [CaregiverLinkStatus.PENDING, CaregiverLinkStatus.ACTIVE] },
          },
          include: {
            caregiver: { select: { id: true, name: true, phone: true, email: true } },
          },
          orderBy: { updatedAt: 'desc' },
        });
      });
  }

  async assertActive(
    caregiverUserId: string,
    seniorMemberId: string,
    capability: 'canBook' | 'canManageCare' | 'canViewRecords',
  ) {
    const link = await this.prisma.caregiverLink.findUnique({
      where: {
        caregiverUserId_seniorMemberId: { caregiverUserId, seniorMemberId },
      },
      include: {
        senior: { include: { user: true, membership: { include: { plan: true } } } },
      },
    });
    if (!link || link.status !== CaregiverLinkStatus.ACTIVE) {
      throw new ForbiddenException('No active caregiver link');
    }
    if (!link[capability]) {
      throw new ForbiddenException(`Caregiver lacks ${capability}`);
    }
    return link;
  }

  async context(caregiverUserId: string, seniorMemberId: string) {
    const link = await this.assertActive(
      caregiverUserId,
      seniorMemberId,
      'canViewRecords',
    );
    const [carePlans, appointments] = await Promise.all([
      this.prisma.carePlan.findMany({
        where: { memberId: seniorMemberId },
        include: { tasks: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.appointment.findMany({
        where: { memberId: seniorMemberId },
        include: {
          clinician: { select: { name: true } },
        },
        orderBy: { startsAt: 'desc' },
        take: 10,
      }),
    ]);

    await this.compliance.audit({
      actorId: caregiverUserId,
      action: 'caregiver.view_context',
      resource: 'MemberProfile',
      resourceId: seniorMemberId,
      phi: true,
    });

    return {
      link: {
        id: link.id,
        relationship: link.relationship,
        canBook: link.canBook,
        canManageCare: link.canManageCare,
        canViewRecords: link.canViewRecords,
      },
      senior: {
        memberId: link.senior.id,
        userId: link.senior.userId,
        name: link.senior.user.name,
        phone: link.senior.user.phone,
        dateOfBirth: link.senior.dateOfBirth,
        city: link.senior.city,
        chronicFlags: link.senior.chronicFlags,
        membership: link.senior.membership,
      },
      carePlans,
      appointments: appointments.map((a) => ({
        id: a.id,
        startsAt: a.startsAt,
        status: a.status,
        modality: a.modality,
        clinician: { name: a.clinician?.name ?? 'Clinician' },
      })),
    };
  }

  async enrollProtocol(
    caregiverUserId: string,
    seniorMemberId: string,
    protocolCode: string,
  ) {
    await this.assertActive(caregiverUserId, seniorMemberId, 'canManageCare');
    return this.care.enrollForMember(seniorMemberId, protocolCode, caregiverUserId);
  }

  async bookSlot(
    caregiverUserId: string,
    seniorMemberId: string,
    slotId: string,
  ) {
    await this.assertActive(caregiverUserId, seniorMemberId, 'canBook');
    const senior = await this.prisma.memberProfile.findUniqueOrThrow({
      where: { id: seniorMemberId },
    });
    return this.scheduling.book(senior.userId, slotId, undefined, {
      bookedByUserId: caregiverUserId,
    });
  }

  async subscribeSenior(
    caregiverUserId: string,
    seniorMemberId: string,
    planCode: PlanCode = PlanCode.SENIOR_CARE,
  ) {
    await this.assertActive(caregiverUserId, seniorMemberId, 'canManageCare');
    const senior = await this.prisma.memberProfile.findUniqueOrThrow({
      where: { id: seniorMemberId },
    });
    return this.membership.subscribe(senior.userId, planCode);
  }

  async requestHomeNurse(
    caregiverUserId: string,
    seniorMemberId: string,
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
    await this.assertActive(caregiverUserId, seniorMemberId, 'canBook');
    const senior = await this.prisma.memberProfile.findUniqueOrThrow({
      where: { id: seniorMemberId },
    });
    return this.homeNursing.request(caregiverUserId, senior.userId, input);
  }

  listHomeNurse(caregiverUserId: string, seniorMemberId: string) {
    return this.assertActive(caregiverUserId, seniorMemberId, 'canViewRecords').then(
      () => this.homeNursing.forMember(seniorMemberId),
    );
  }
}
