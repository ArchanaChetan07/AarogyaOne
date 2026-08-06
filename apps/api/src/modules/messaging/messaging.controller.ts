import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Post,
  Query,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import type { Response } from 'express';
import { MessagingService } from './messaging.service';

class InboundDto {
  @IsString()
  waId!: string;

  @IsString()
  text!: string;

  @IsOptional()
  @IsString()
  name?: string;
}

@Controller('messaging/whatsapp')
export class MessagingController {
  constructor(private readonly messaging: MessagingService) {}

  @Get('webhook')
  verify(
    @Query('hub.mode') mode: string | undefined,
    @Query('hub.verify_token') token: string | undefined,
    @Query('hub.challenge') challenge: string | undefined,
    @Res() res: Response,
  ) {
    const result = this.messaging.verifyWebhook(mode, token, challenge);
    if (!result.ok) {
      return res.status(403).send('Verification failed');
    }
    return res.status(200).type('text/plain').send(result.challenge);
  }

  @Post('webhook')
  async webhook(
    @Body() body: Record<string, unknown>,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const raw = JSON.stringify(body);
    if (!this.messaging.verifyMetaSignature(raw, signature)) {
      res.status(401);
      return { error: 'Invalid signature' };
    }
    const inbound = this.messaging.extractInbound(body);
    if (!inbound) {
      return { ok: true, received: true };
    }
    return this.messaging.handleInbound(inbound);
  }

  /** Dev/simulator inbound — requires shared secret (never open in production). */
  @Post('inbound')
  inbound(
    @Body() dto: InboundDto,
    @Headers('x-inbound-secret') secret: string | undefined,
  ) {
    const isProd = process.env.NODE_ENV === 'production';
    if (isProd) {
      throw new ForbiddenException(
        'Use the signed Meta webhook in production',
      );
    }
    const expected =
      process.env.WHATSAPP_INBOUND_SECRET ?? 'aarogyaone-dev-inbound';
    if (secret !== expected) {
      throw new UnauthorizedException('Invalid inbound secret');
    }
    return this.messaging.handleInbound(dto);
  }
}
