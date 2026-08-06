import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ConsentType } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { ADMIN_ROLES, AuthRoles, CLINICAL_ROLES } from '../../common/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UseGuards } from '@nestjs/common';
import { ComplianceService } from './compliance.service';

class ConsentDto {
  @IsEnum(ConsentType)
  type!: ConsentType;

  @IsBoolean()
  granted!: boolean;

  @IsOptional()
  @IsString()
  version?: string;
}

class BreakGlassDto {
  @IsString()
  memberId!: string;

  @IsString()
  @MinLength(10)
  reason!: string;

  @IsOptional()
  @IsNumber()
  durationMinutes?: number;
}

class DrillDto {
  @IsString()
  notes!: string;
}

@Controller('compliance')
export class ComplianceController {
  constructor(private readonly compliance: ComplianceService) {}

  @UseGuards(JwtAuthGuard)
  @Post('consent')
  async consent(@CurrentUser() user: AuthUser, @Body() dto: ConsentDto) {
    const row = await this.compliance.recordConsent(
      user.sub,
      dto.type,
      dto.granted,
      { version: dto.version },
    );
    await this.compliance.audit({
      actorId: user.sub,
      action: 'consent.record',
      resource: 'ConsentRecord',
      resourceId: row.id,
      phi: false,
      metadata: { type: dto.type, granted: dto.granted },
    });
    return row;
  }

  @UseGuards(JwtAuthGuard)
  @Get('consent')
  list(@CurrentUser() user: AuthUser) {
    return this.compliance.listConsents(user.sub);
  }

  @Get('telemedicine-rules')
  teleRules() {
    return this.compliance.telemedicineRules();
  }

  @Get('backup-dr')
  backupDr() {
    return this.compliance.backupDrPolicy();
  }

  @AuthRoles(...ADMIN_ROLES)
  @Get('audit')
  audit(@Query('limit') limit?: string) {
    return this.compliance.listAudit(limit ? Number(limit) : 100);
  }

  @AuthRoles(...CLINICAL_ROLES)
  @Post('break-glass')
  breakGlass(@CurrentUser() user: AuthUser, @Body() dto: BreakGlassDto) {
    return this.compliance.requestBreakGlass(
      user.sub,
      dto.memberId,
      dto.reason,
      dto.durationMinutes,
    );
  }

  @AuthRoles(...ADMIN_ROLES)
  @Post('break-glass/:id/revoke')
  revoke(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.compliance.revokeBreakGlass(user.sub, id);
  }

  @AuthRoles(...ADMIN_ROLES)
  @Post('dr-drill')
  drill(@Body() dto: DrillDto) {
    return this.compliance.recordDrDrill(dto.notes);
  }
}
