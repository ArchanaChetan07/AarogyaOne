import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DOCTOR_SPECIALTIES,
  FREQUENT_SPECIALTIES,
  resolveSpecialtyLabel,
} from '@aarogyaone/domain';
import { AppointmentStatus, Role } from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { ComplianceService } from '../compliance/compliance.service';
import { MembershipService } from '../membership/membership.service';

@Injectable()
export class SchedulingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
    private readonly membership: MembershipService,
    private readonly redis: RedisService,
  ) {}

  async createSlots(
    clinicianUserId: string,
    slots: { startsAt: string; endsAt: string }[],
  ) {
    const clin = await this.prisma.clinicianProfile.findUnique({
      where: { userId: clinicianUserId },
      include: { partner: true },
    });
    if (!clin) throw new NotFoundException('Clinician profile required');
    if (clin.licenseStatus !== 'VERIFIED' || !clin.isPanelActive) {
      throw new ForbiddenException(
        `License not verified (status: ${clin.licenseStatus}). Ops must verify before publishing slots.`,
      );
    }
    if (
      clin.partner &&
      (clin.partner.status !== 'ACTIVE' || !clin.partner.isActive)
    ) {
      throw new ForbiddenException('Clinic partner is not ACTIVE');
    }
    return this.prisma.$transaction(
      slots.map((s) =>
        this.prisma.availabilitySlot.create({
          data: {
            clinicianId: clin.id,
            startsAt: new Date(s.startsAt),
            endsAt: new Date(s.endsAt),
          },
        }),
      ),
    );
  }

  listOpenSlots(city?: string, specialty?: string) {
    const specialtyLabel = resolveSpecialtyLabel(specialty);
    return this.prisma.availabilitySlot.findMany({
      where: {
        isBooked: false,
        startsAt: { gte: new Date() },
        clinician: {
          AND: [
            { licenseStatus: 'VERIFIED', isPanelActive: true },
            ...(city ? [{ city }] : []),
            ...(specialtyLabel ? [{ specialty: specialtyLabel }] : []),
            {
              OR: [
                { partnerId: null },
                { partner: { is: { status: 'ACTIVE', isActive: true } } },
              ],
            },
          ],
        },
      },
      include: {
        clinician: {
          include: {
            user: true,
            partner: { select: { name: true, status: true } },
          },
        },
      },
      orderBy: { startsAt: 'asc' },
      take: 50,
    });
  }

  listSpecialties() {
    return {
      specialties: DOCTOR_SPECIALTIES,
      frequent: FREQUENT_SPECIALTIES,
    };
  }

  async book(
    userId: string,
    slotId: string,
    triageCaseId?: string,
    meta?: { bookedByUserId?: string },
  ) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
      include: { membership: true },
    });
    if (!member) throw new NotFoundException('Member not found');

    const hasTeleConsent =
      await this.compliance.requireTelemedicineConsent(userId);
    if (!hasTeleConsent) {
      throw new BadRequestException(
        'TELEMEDICINE consent required before booking a teleconsult',
      );
    }

    const fair = await this.membership.checkFairUse(member.id);
    if (!fair.allowed) throw new BadRequestException(fair.reason);

    const appointment = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.availabilitySlot.updateMany({
        where: { id: slotId, isBooked: false },
        data: { isBooked: true },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException('Slot unavailable');
      }
      const slot = await tx.availabilitySlot.findUniqueOrThrow({
        where: { id: slotId },
        include: {
          clinician: { include: { partner: true, user: { select: { name: true } } } },
        },
      });

      if (
        slot.clinician.licenseStatus !== 'VERIFIED' ||
        !slot.clinician.isPanelActive
      ) {
        throw new BadRequestException(
          `Cannot book unverified doctor (license: ${slot.clinician.licenseStatus})`,
        );
      }
      if (
        slot.clinician.partner &&
        (slot.clinician.partner.status !== 'ACTIVE' ||
          !slot.clinician.partner.isActive)
      ) {
        throw new BadRequestException('Clinic partner is not active');
      }

      if (member.membershipId) {
        await tx.membership.update({
          where: { id: member.membershipId },
          data: { fairUseUsed: { increment: 1 } },
        });
      }

      return tx.appointment.create({
        data: {
          memberId: member.id,
          clinicianId: slot.clinician.userId,
          triageCaseId,
          startsAt: slot.startsAt,
          endsAt: slot.endsAt,
          modality: 'tele',
          videoRoomId: `room_${slotId}`,
          status: 'SCHEDULED',
        },
      });
    });

    // Collect co-pay when over fair-use
    if (fair.overFairUse && (fair.copayInr ?? 0) > 0) {
      await this.prisma.payment.create({
        data: {
          membershipId: member.membershipId!,
          amountInr: fair.copayInr!,
          status: 'copay_pending',
          providerRef: `copay_${appointment.id}`,
        },
      });
      await this.redis.enqueue('billing.copay', {
        appointmentId: appointment.id,
        amountInr: fair.copayInr,
        memberId: member.id,
      });
    }

    await this.prisma.utilizationEvent.create({
      data: {
        memberId: member.id,
        kind: 'teleconsult_booked',
        costInr: fair.overFairUse ? (fair.copayInr ?? 199) : 0,
        marginInr: fair.overFairUse ? 50 : 120,
        city: member.city,
      },
    });

    await this.compliance.audit({
      actorId: meta?.bookedByUserId ?? userId,
      action: 'appointment.book',
      resource: 'Appointment',
      resourceId: appointment.id,
      phi: true,
      metadata: {
        overFairUse: fair.overFairUse,
        copayInr: fair.copayInr,
        bookedForUserId: userId,
        caregiverProxy: Boolean(meta?.bookedByUserId),
      },
    });

    await this.redis.enqueue('whatsapp.outbound', {
      memberId: member.id,
      template: 'appointment_booked',
      text: `Your AarogyaOne teleconsult is booked for ${appointment.startsAt.toISOString()}`,
    });

    return { appointment, fairUse: fair };
  }

  async cancel(userId: string, role: string, appointmentId: string) {
    const appt = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { member: true },
    });
    if (!appt) throw new NotFoundException('Appointment not found');
    const isOwner = appt.member.userId === userId;
    const isClinician = appt.clinicianId === userId;
    const isStaff = (
      [Role.OPS_ADMIN, Role.SUPER_ADMIN, Role.CARE_MANAGER] as string[]
    ).includes(role);
    if (!isOwner && !isClinician && !isStaff) {
      throw new ForbiddenException('Cannot cancel this appointment');
    }
    if (appt.status !== AppointmentStatus.SCHEDULED) {
      throw new BadRequestException('Only SCHEDULED appointments can be cancelled');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.appointment.update({
        where: { id: appointmentId },
        data: { status: 'CANCELLED' },
      });
      await tx.availabilitySlot.updateMany({
        where: {
          startsAt: appt.startsAt,
          endsAt: appt.endsAt,
          clinician: { userId: appt.clinicianId ?? undefined },
          isBooked: true,
        },
        data: { isBooked: false },
      });

      // Refund one fair-use unit when cancelling a scheduled teleconsult
      if (appt.member.membershipId) {
        const membership = await tx.membership.findUnique({
          where: { id: appt.member.membershipId },
        });
        if (membership && membership.fairUseUsed > 0) {
          await tx.membership.update({
            where: { id: membership.id },
            data: { fairUseUsed: { decrement: 1 } },
          });
        }
      }
    });
    return { ok: true };
  }

  async reschedule(
    userId: string,
    appointmentId: string,
    newSlotId: string,
  ) {
    await this.cancel(userId, Role.MEMBER, appointmentId);
    return this.book(userId, newSlotId);
  }

  async markNoShow(actorId: string, appointmentId: string) {
    const appt = await this.prisma.appointment.update({
      where: { id: appointmentId },
      data: { status: 'NO_SHOW' },
    });
    await this.compliance.audit({
      actorId,
      action: 'appointment.no_show',
      resource: 'Appointment',
      resourceId: appointmentId,
      phi: true,
    });
    return appt;
  }

  async myAppointments(userId: string) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!member) return [];
    return this.prisma.appointment.findMany({
      where: { memberId: member.id },
      orderBy: { startsAt: 'desc' },
    });
  }

  async clinicianSchedule(clinicianUserId: string) {
    return this.prisma.appointment.findMany({
      where: { clinicianId: clinicianUserId },
      include: { member: { include: { user: true } } },
      orderBy: { startsAt: 'asc' },
    });
  }

  async videoToken(actorId: string, role: string, appointmentId: string) {
    const appt = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { member: true },
    });
    if (!appt) throw new NotFoundException('Appointment not found');

    const allowed =
      appt.member.userId === actorId ||
      appt.clinicianId === actorId ||
      (
        [Role.OPS_ADMIN, Role.SUPER_ADMIN, Role.CARE_MANAGER] as string[]
      ).includes(role);
    if (!allowed) throw new ForbiddenException('Not a participant');

    const appId = process.env.AGORA_APP_ID;
    const cert = process.env.AGORA_APP_CERTIFICATE;
    const channel = appt.videoRoomId ?? `consult_${appointmentId}`;

    if (appId && cert) {
      // Minimal Agora token stub structure — replace with agora-access-token SDK in prod
      const token = crypto
        .createHmac('sha256', cert)
        .update(`${appId}:${channel}:${actorId}`)
        .digest('hex');
      return {
        appointmentId,
        provider: 'agora',
        appId,
        token,
        channel,
        uid: actorId,
      };
    }

    return {
      appointmentId,
      provider: 'stub',
      token: crypto
        .createHmac('sha256', process.env.JWT_SECRET ?? 'dev')
        .update(`${appointmentId}:${actorId}`)
        .digest('hex'),
      channel,
    };
  }
}
