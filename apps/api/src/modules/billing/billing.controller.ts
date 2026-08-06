import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { IsNumber, IsOptional, IsString } from 'class-validator';
import {
  ADMIN_ROLES,
  AuthRoles,
  PARTNER_ROLES,
} from '../../common/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { BillingService } from './billing.service';

class WebhookDto {
  @IsString()
  event!: string;

  @IsOptional()
  @IsString()
  subscriptionId?: string;

  @IsOptional()
  @IsString()
  paymentId?: string;

  @IsOptional()
  @IsNumber()
  amountInr?: number;

  @IsOptional()
  @IsString()
  membershipId?: string;
}

class SettlementDto {
  @IsString()
  periodStart!: string;

  @IsString()
  periodEnd!: string;
}

class InsuranceHookDto {
  @IsString()
  ref!: string;
}

@Controller('billing')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Post('razorpay/webhook')
  webhook(
    @Body() dto: WebhookDto,
    @Headers('x-razorpay-signature') signature?: string,
  ) {
    return this.billing.handleRazorpayWebhook(
      JSON.stringify(dto),
      signature,
      dto,
    );
  }

  @AuthRoles(...ADMIN_ROLES)
  @Post('settlements/run')
  settlements(@Body() dto: SettlementDto) {
    return this.billing.runPartnerSettlements(dto.periodStart, dto.periodEnd);
  }

  @AuthRoles(...ADMIN_ROLES)
  @Get('margin')
  margin(@Query('from') from?: string, @Query('to') to?: string) {
    return this.billing.contributionMargin(from, to);
  }

  @UseGuards(JwtAuthGuard)
  @Post('opd-wallet')
  wallet(@CurrentUser() user: AuthUser) {
    return this.billing.ensureOpdWallet(user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Post('opd-wallet/insurance-hook')
  insuranceHook(@CurrentUser() user: AuthUser, @Body() dto: InsuranceHookDto) {
    return this.billing.linkInsuranceAdjacent(user.sub, dto.ref);
  }

  @AuthRoles(...ADMIN_ROLES, ...PARTNER_ROLES)
  @Get('settlements')
  listSettlements(@CurrentUser() user: AuthUser) {
    return this.billing.listSettlements(user);
  }
}
