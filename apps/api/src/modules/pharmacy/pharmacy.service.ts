import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NetworkService } from '../network/network.service';
import { RedisService } from '../../redis/redis.service';

@Injectable()
export class PharmacyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly network: NetworkService,
    private readonly redis: RedisService,
  ) {}

  async fulfillMedicationRequest(medicationRequestId: string, city?: string) {
    const med = await this.prisma.medicationRequest.findUnique({
      where: { id: medicationRequestId },
      include: { member: true },
    });
    if (!med) throw new NotFoundException('Medication request not found');

    const partner = await this.network.routePartner(
      'PHARMACY',
      city ?? med.member.city,
    );

    const order = await this.prisma.pharmacyOrder.create({
      data: {
        memberId: med.memberId,
        medicationRequestId: med.id,
        partnerId: partner?.id,
        status: 'SUBMITTED',
      },
      include: { partner: true, medicationRequest: true },
    });

    await this.prisma.medicationRequest.update({
      where: { id: med.id },
      data: { status: 'SUBMITTED' },
    });

    await this.redis.enqueue('whatsapp.outbound', {
      memberId: med.memberId,
      template: 'rx_submitted',
      orderId: order.id,
    });

    await this.redis.enqueue('care.adherence_nudge', {
      memberId: med.memberId,
      medicationRequestId: med.id,
      dueInDays: 3,
    });

    return order;
  }

  async updateStatus(
    actorId: string,
    role: string,
    orderId: string,
    status: 'ACCEPTED' | 'FULFILLED' | 'FAILED',
  ) {
    await this.assertPartnerOrderAccess(actorId, role, orderId);
    const order = await this.prisma.pharmacyOrder.update({
      where: { id: orderId },
      data: { status },
    });
    if (order.medicationRequestId) {
      await this.prisma.medicationRequest.update({
        where: { id: order.medicationRequestId },
        data: { status },
      });
    }
    return order;
  }

  async listForPartner(actorId: string, role: string, partnerId: string) {
    const scopedId = await this.resolvePartnerScope(actorId, role, partnerId);
    return this.prisma.pharmacyOrder.findMany({
      where: { partnerId: scopedId },
      include: {
        member: { include: { user: true } },
        medicationRequest: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async resolvePartnerScope(
    actorId: string,
    role: string,
    requestedPartnerId: string,
  ) {
    if (role === Role.OPS_ADMIN || role === Role.SUPER_ADMIN) {
      return requestedPartnerId;
    }
    const user = await this.prisma.user.findUnique({ where: { id: actorId } });
    if (!user?.partnerId) {
      throw new ForbiddenException('No partner linked to this account');
    }
    if (user.partnerId !== requestedPartnerId) {
      throw new ForbiddenException('Cannot access another partner’s orders');
    }
    return user.partnerId;
  }

  private async assertPartnerOrderAccess(
    actorId: string,
    role: string,
    orderId: string,
  ) {
    if (role === Role.OPS_ADMIN || role === Role.SUPER_ADMIN) return;
    const order = await this.prisma.pharmacyOrder.findUnique({
      where: { id: orderId },
    });
    if (!order) throw new NotFoundException('Order not found');
    const user = await this.prisma.user.findUnique({ where: { id: actorId } });
    if (!user?.partnerId || user.partnerId !== order.partnerId) {
      throw new ForbiddenException('Cannot update another partner’s order');
    }
  }

  async mine(userId: string) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!member) throw new NotFoundException('Member not found');
    return this.prisma.pharmacyOrder.findMany({
      where: { memberId: member.id },
      include: {
        partner: true,
        medicationRequest: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
