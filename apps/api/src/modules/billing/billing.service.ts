import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { verifyRazorpaySignature } from '../../common/crypto.util';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class BillingService {
  constructor(private readonly prisma: PrismaService) {}

  async handleRazorpayWebhook(
    rawBody: string,
    signature: string | undefined,
    payload: {
      event: string;
      subscriptionId?: string;
      paymentId?: string;
      amountInr?: number;
      membershipId?: string;
    },
  ) {
    const ok = verifyRazorpaySignature(
      rawBody,
      signature,
      process.env.RAZORPAY_WEBHOOK_SECRET,
    );
    if (!ok) throw new UnauthorizedException('Invalid Razorpay signature');

    if (payload.event === 'subscription.charged' && payload.membershipId) {
      const membership = await this.prisma.membership.findUnique({
        where: { id: payload.membershipId },
      });
      if (!membership) {
        throw new NotFoundException('Membership not found for webhook');
      }
      return this.prisma.payment.create({
        data: {
          membershipId: payload.membershipId,
          amountInr: payload.amountInr ?? 0,
          providerRef: payload.paymentId,
          status: 'paid',
        },
      });
    }
    if (payload.event === 'subscription.halted' && payload.membershipId) {
      const membership = await this.prisma.membership.findUnique({
        where: { id: payload.membershipId },
      });
      if (!membership) {
        throw new NotFoundException('Membership not found for webhook');
      }
      return this.prisma.membership.update({
        where: { id: payload.membershipId },
        data: { status: 'PAST_DUE' },
      });
    }
    return { ok: true, ignored: true };
  }

  async runPartnerSettlements(periodStart: string, periodEnd: string) {
    const partners = await this.prisma.partner.findMany({
      where: { isActive: true },
    });
    const start = new Date(periodStart);
    const end = new Date(periodEnd);
    const created = [];

    for (const partner of partners) {
      let amountInr = 0;
      if (partner.type === 'LAB') {
        const labs = await this.prisma.labOrder.count({
          where: {
            partnerId: partner.id,
            status: 'FULFILLED',
            createdAt: { gte: start, lte: end },
          },
        });
        amountInr = labs * 200;
      } else if (partner.type === 'PHARMACY') {
        const rxs = await this.prisma.pharmacyOrder.count({
          where: {
            partnerId: partner.id,
            status: 'FULFILLED',
            createdAt: { gte: start, lte: end },
          },
        });
        amountInr = rxs * 50;
      } else {
        amountInr = 500;
      }

      const settlement = await this.prisma.partnerSettlement.create({
        data: {
          partnerId: partner.id,
          periodStart: start,
          periodEnd: end,
          amountInr,
          status: 'pending',
        },
      });
      created.push(settlement);
    }
    return created;
  }

  async ensureOpdWallet(userId: string) {
    const member = await this.prisma.memberProfile.findUnique({
      where: { userId },
    });
    if (!member) throw new NotFoundException('Member not found');
    return this.prisma.opdWallet.upsert({
      where: { memberId: member.id },
      create: {
        memberId: member.id,
        balanceInr: 0,
        insuranceAdjacentRef: null,
      },
      update: {},
    });
  }

  async linkInsuranceAdjacent(userId: string, ref: string) {
    const wallet = await this.ensureOpdWallet(userId);
    return this.prisma.opdWallet.update({
      where: { id: wallet.id },
      data: { insuranceAdjacentRef: ref },
    });
  }

  async chargeCopay(membershipId: string, amountInr: number, ref: string) {
    return this.prisma.payment.create({
      data: {
        membershipId,
        amountInr,
        status: process.env.RAZORPAY_KEY_ID ? 'copay_initiated' : 'copay_simulated',
        providerRef: ref,
      },
    });
  }

  async listSettlements(actor?: { sub: string; role: string }) {
    let partnerId: string | undefined;
    if (
      actor &&
      ['PARTNER_LAB', 'PARTNER_PHARMACY', 'PARTNER_CLINIC'].includes(actor.role)
    ) {
      const user = await this.prisma.user.findUnique({ where: { id: actor.sub } });
      partnerId = user?.partnerId ?? undefined;
    }
    return this.prisma.partnerSettlement.findMany({
      where: partnerId ? { partnerId } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { partner: true },
    });
  }

  contributionMargin(from?: string, to?: string) {
    const createdAt =
      from || to
        ? {
            gte: from ? new Date(from) : undefined,
            lte: to ? new Date(to) : undefined,
          }
        : undefined;
    return this.prisma.utilizationEvent.groupBy({
      by: ['city'],
      where: { createdAt },
      _sum: { marginInr: true, costInr: true },
      _count: true,
    });
  }
}
