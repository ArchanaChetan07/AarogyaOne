import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { timingSafeEqualString } from '../../common/crypto.util';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { TriageService } from '../triage/triage.service';

@Injectable()
export class MessagingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly triage: TriageService,
  ) {}

  verifyWebhook(mode?: string, token?: string, challenge?: string) {
    const expected = process.env.WHATSAPP_VERIFY_TOKEN ?? 'aarogyaone-wa-verify';
    if (mode === 'subscribe' && token === expected && challenge) {
      return { ok: true as const, challenge };
    }
    return { ok: false as const };
  }

  verifyMetaSignature(rawBody: string, signatureHeader?: string): boolean {
    const secret = process.env.WHATSAPP_APP_SECRET;
    if (!secret) {
      return process.env.NODE_ENV !== 'production';
    }
    if (!signatureHeader?.startsWith('sha256=')) return false;
    const sig = signatureHeader.slice('sha256='.length);
    const crypto = require('crypto') as typeof import('crypto');
    const expected = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');
    return timingSafeEqualString(expected, sig);
  }

  /** Parse Meta Cloud API webhook or simplified test payload */
  extractInbound(body: Record<string, unknown>): {
    waId: string;
    text: string;
    name?: string;
  } | null {
    const simplified = body as { waId?: string; text?: string; name?: string };
    if (simplified.waId && simplified.text) {
      return {
        waId: simplified.waId,
        text: simplified.text,
        name: simplified.name,
      };
    }

    const entry = (body as { entry?: unknown[] }).entry;
    if (!Array.isArray(entry)) return null;
    for (const e of entry) {
      const changes = (e as { changes?: unknown[] }).changes ?? [];
      for (const c of changes) {
        const value = (c as { value?: Record<string, unknown> }).value;
        if (!value) continue;
        const messages = value.messages as
          | { from: string; text?: { body?: string }; type?: string }[]
          | undefined;
        const contacts = value.contacts as
          | { profile?: { name?: string } }[]
          | undefined;
        if (messages?.[0]?.from) {
          const msg = messages[0];
          const text =
            msg.text?.body ??
            (msg.type === 'button'
              ? String((msg as { button?: { text?: string } }).button?.text ?? '')
              : '');
          if (!text) return null;
          return {
            waId: msg.from.startsWith('+') ? msg.from : `+${msg.from}`,
            text,
            name: contacts?.[0]?.profile?.name,
          };
        }
      }
    }
    return null;
  }

  async handleInbound(body: {
    waId: string;
    text: string;
    name?: string;
  }) {
    const session = await this.prisma.whatsAppSession.upsert({
      where: { waId: body.waId },
      create: { waId: body.waId, state: 'idle' },
      update: {},
    });

    let user = await this.prisma.user.findUnique({
      where: { phone: body.waId },
      include: { memberProfile: true },
    });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          phone: body.waId,
          name: body.name ?? `WA ${body.waId.slice(-4)}`,
          role: 'MEMBER',
          memberProfile: { create: { city: 'Bengaluru' } },
        },
        include: { memberProfile: true },
      });
    }

    const lower = body.text.trim().toLowerCase();
    if (lower === 'book') {
      await this.redis.enqueue('whatsapp.outbound', {
        waId: body.waId,
        text: 'Open the Member app to book a slot, or reply with your symptom to start triage.',
      });
      return { sessionId: session.id, action: 'book_hint' };
    }

    await this.prisma.whatsAppSession.update({
      where: { id: session.id },
      data: {
        memberId: user.memberProfile?.id,
        state: 'triage',
        contextJson: { lastText: body.text } as Prisma.InputJsonValue,
      },
    });

    const triage = await this.triage.createCase(user.id, {
      chiefComplaint: body.text,
      redFlags: [],
      chronicConditions: user.memberProfile?.chronicFlags ?? [],
      channel: 'whatsapp',
    });

    const reply = this.buildReply(triage.tier, triage.rationale);
    await this.redis.enqueue('whatsapp.outbound', {
      waId: body.waId,
      text: reply,
      triageCaseId: triage.id,
    });

    return { sessionId: session.id, triageCaseId: triage.id, reply };
  }

  private buildReply(tier: string, rationale: string[]) {
    return [
      `AarogyaOne care navigation received your message.`,
      `Suggested route: ${tier}.`,
      rationale[0] ? `Why: ${rationale[0]}` : '',
      tier === 'EMERGENCY'
        ? 'If this is an emergency, please call local emergency services / go to the nearest ER now.'
        : 'A care manager will follow up. Reply BOOK for booking help, or open the member app.',
    ]
      .filter(Boolean)
      .join('\n');
  }
}
