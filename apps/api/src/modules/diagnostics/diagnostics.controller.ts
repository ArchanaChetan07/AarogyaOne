import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { IsArray, IsOptional, IsString } from 'class-validator';
import {
  AuthRoles,
  CLINICAL_ROLES,
  PARTNER_ROLES,
} from '../../common/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DiagnosticsService } from './diagnostics.service';

class CreateLabDto {
  @IsArray()
  tests!: string[];

  @IsOptional()
  @IsString()
  encounterId?: string;

  @IsOptional()
  @IsString()
  memberId?: string;

  @IsOptional()
  @IsString()
  city?: string;
}

class StatusDto {
  @IsString()
  status!: 'ACCEPTED' | 'IN_PROGRESS' | 'FULFILLED' | 'FAILED';

  @IsOptional()
  @IsString()
  reportUrl?: string;
}

@Controller('diagnostics')
export class DiagnosticsController {
  constructor(private readonly diagnostics: DiagnosticsService) {}

  @UseGuards(JwtAuthGuard)
  @Post('orders')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateLabDto) {
    return this.diagnostics.createOrder(
      user.sub,
      user.role,
      dto.tests,
      dto.encounterId,
      dto.city,
      dto.memberId,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.diagnostics.mine(user.sub);
  }

  @AuthRoles(...PARTNER_ROLES, ...CLINICAL_ROLES)
  @Get('partner/:partnerId')
  partnerOrders(
    @CurrentUser() user: AuthUser,
    @Param('partnerId') partnerId: string,
  ) {
    return this.diagnostics.listForPartner(user.sub, user.role, partnerId);
  }

  @AuthRoles(...PARTNER_ROLES, ...CLINICAL_ROLES)
  @Patch('orders/:id/status')
  status(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: StatusDto,
  ) {
    return this.diagnostics.updateStatus(
      user.sub,
      user.role,
      id,
      dto.status,
      dto.reportUrl,
    );
  }
}
