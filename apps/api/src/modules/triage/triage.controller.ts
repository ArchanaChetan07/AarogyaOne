import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { TriageTier } from '@prisma/client';
import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AuthRoles, CARE_ROLES } from '../../common/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TriageService } from './triage.service';

class VitalsHintDto {
  @IsOptional()
  @IsNumber()
  systolic?: number;

  @IsOptional()
  @IsNumber()
  diastolic?: number;

  @IsOptional()
  @IsNumber()
  glucoseMgDl?: number;
}

class CreateTriageDto {
  @IsString()
  chiefComplaint!: string;

  @IsOptional()
  @IsArray()
  redFlags?: string[];

  @IsOptional()
  @IsArray()
  chronicConditions?: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => VitalsHintDto)
  vitalsHint?: VitalsHintDto;

  @IsOptional()
  @IsString()
  channel?: string;
}

class OverrideDto {
  @IsString()
  humanOverrideTier!: TriageTier;
}

class AssignDto {
  @IsString()
  assigneeId!: string;
}

@Controller('triage')
@UseGuards(JwtAuthGuard)
export class TriageController {
  constructor(private readonly triage: TriageService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateTriageDto) {
    this.triage.assertNotAutoDiagnose();
    return this.triage.createCase(user.sub, {
      chiefComplaint: dto.chiefComplaint,
      redFlags: dto.redFlags ?? [],
      chronicConditions: dto.chronicConditions ?? [],
      vitalsHint: dto.vitalsHint,
      channel: dto.channel,
    });
  }

  @AuthRoles(...CARE_ROLES)
  @Get('queue')
  queue() {
    return this.triage.queue();
  }

  @AuthRoles(...CARE_ROLES)
  @Get(':id')
  get(@Param('id') id: string) {
    return this.triage.get(id);
  }

  @AuthRoles(...CARE_ROLES)
  @Post(':id/override')
  override(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: OverrideDto,
  ) {
    return this.triage.override(id, user.sub, dto.humanOverrideTier);
  }

  @AuthRoles(...CARE_ROLES)
  @Post(':id/assign')
  assign(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: AssignDto) {
    return this.triage.assign(id, dto.assigneeId ?? user.sub);
  }
}
