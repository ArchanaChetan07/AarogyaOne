import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NetworkService } from '../network/network.service';
import { RedisService } from '../../redis/redis.service';

const CLINICAL_ORDER_ROLES: string[] = [
  Role.CLINICIAN,
  Role.CARE_MANAGER,
  Role.NURSE,
  Role.OPS_ADMIN,
  Role.SUPER_ADMIN,
];

@Injectable()
export class DiagnosticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly network: NetworkService,
    private readonly redis: RedisService,
  ) {}

  async createOrder(
    actorId: string,
    role: string,
    tests: string[],
    encounterId?: string,
    city?: string,
    memberId?: string,
  ) {
    const member = await this.resolveMember(actorId, role, {
      encounterId,
      memberId,
    });

    const recent = await this.prisma.labOrder.findMany({
      where: {
        memberId: member.id,
        createdAt: { gte: new Date(Date.now() - 30 * 86400000) },
      },
    });
    const recentTests = new Set(recent.flatMap((o) => o.tests));
    const duplicateWarning = tests.some((t) => recentTests.has(t));

    const partner = await this.network.routePartner('LAB', city ?? member.city);

    const order = await this.prisma.labOrder.create({
      data: {
        memberId: member.id,
        encounterId,
        partnerId: partner?.id,
        tests,
        duplicateWarning,
        status: 'SUBMITTED',
      },
      include: { partner: true },
    });

    await this.redis.enqueue('whatsapp.outbound', {
      memberId: member.id,
      template: 'lab_order_submitted',
      orderId: order.id,
    });

    return order;
  }

  private async resolveMember(
    actorId: string,
    role: string,
    opts: { encounterId?: string; memberId?: string },
  ) {
    if (opts.encounterId) {
      const encounter = await this.prisma.encounter.findUnique({
        where: { id: opts.encounterId },
        include: { member: true },
      });
      if (!encounter) throw new NotFoundException('Encounter not found');
      if (
        CLINICAL_ORDER_ROLES.includes(role) ||
        encounter.member.userId === actorId
      ) {
        return encounter.member;
      }
      throw new ForbiddenException('Cannot order labs for this encounter');
    }

    if (opts.memberId && CLINICAL_ORDER_ROLES.includes(role)) {
      const member = await this.prisma.memberProfile.findUnique({
        where: { id: opts.memberId },
      });
      if (!member) throw new NotFoundException('Member not found');
      return member;
    }

    const member = await this.prisma.memberProfile.findUnique({
      where: { userId: actorId },
    });
    if (!member) throw new NotFoundException('Member not found');
    return member;
  }

  async updateStatus(
    actorId: string,
    role: string,
    orderId: string,
    status: 'ACCEPTED' | 'IN_PROGRESS' | 'FULFILLED' | 'FAILED',
    reportUrl?: string,
  ) {
    await this.assertPartnerOrderAccess(actorId, role, orderId);
    const order = await this.prisma.labOrder.update({
      where: { id: orderId },
      data: { status, reportUrl },
    });
    if (status === 'FULFILLED') {
      await this.redis.enqueue('whatsapp.outbound', {
        memberId: order.memberId,
        template: 'lab_result_ready',
        orderId,
      });
    }
    return order;
  }

  async listForPartner(actorId: string, role: string, partnerId: string) {
    const scopedId = await this.resolvePartnerScope(actorId, role, partnerId);
    return this.prisma.labOrder.findMany({
      where: { partnerId: scopedId },
      include: { member: { include: { user: true } } },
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
    if (
      role === Role.CARE_MANAGER ||
      role === Role.NURSE ||
      role === Role.CLINICIAN
    ) {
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
    if (
      role === Role.CARE_MANAGER ||
      role === Role.NURSE ||
      role === Role.CLINICIAN
    ) {
      return;
    }
    const order = await this.prisma.labOrder.findUnique({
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
    if (!member) return [];
    return this.prisma.labOrder.findMany({
      where: { memberId: member.id },
      include: { partner: true },
      orderBy: { createdAt: 'desc' },
    });
  }
}
