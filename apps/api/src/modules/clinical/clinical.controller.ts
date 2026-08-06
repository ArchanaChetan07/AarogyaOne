import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { createReadStream } from 'fs';
import { AuthRoles, CLINICAL_ROLES } from '../../common/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ClinicalService } from './clinical.service';

class MedDto {
  @IsString()
  drugName!: string;

  @IsOptional()
  @IsString()
  dose?: string;

  @IsOptional()
  @IsString()
  frequency?: string;

  @IsOptional()
  @IsNumber()
  durationDays?: number;
}

class EncounterDto {
  @IsString()
  appointmentId!: string;

  @IsOptional()
  @IsString()
  soapSubjective?: string;

  @IsOptional()
  @IsString()
  soapObjective?: string;

  @IsOptional()
  @IsString()
  soapAssessment?: string;

  @IsOptional()
  @IsString()
  soapPlan?: string;

  @IsOptional()
  @IsString()
  protocolCode?: string;

  @IsOptional()
  protocolChecklist?: Record<string, boolean>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MedDto)
  medications?: MedDto[];
}

class VitalDto {
  @IsString()
  code!: string;

  @IsString()
  value!: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsString()
  recordedAt?: string;
}

class VitalsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VitalDto)
  vitals!: VitalDto[];
}

class AllergyDto {
  @IsString()
  substance!: string;

  @IsOptional()
  @IsString()
  reaction?: string;

  @IsOptional()
  @IsString()
  severity?: string;
}

class ConditionDto {
  @IsString()
  memberUserId!: string;

  @IsString()
  display!: string;

  @IsOptional()
  @IsString()
  code?: string;
}

class DocumentDto {
  @IsString()
  kind!: string;

  @IsString()
  fileName!: string;

  @IsString()
  contentBase64!: string;

  @IsOptional()
  @IsString()
  mimeType?: string;
}

@Controller('clinical')
@UseGuards(JwtAuthGuard)
export class ClinicalController {
  constructor(private readonly clinical: ClinicalService) {}

  @AuthRoles(Role.CLINICIAN, ...CLINICAL_ROLES)
  @Post('encounters')
  encounter(@CurrentUser() user: AuthUser, @Body() dto: EncounterDto) {
    return this.clinical.createEncounter(user.sub, dto);
  }

  @Get('timeline')
  timeline(
    @CurrentUser() user: AuthUser,
    @Query('userId') userId?: string,
  ) {
    return this.clinical.timeline(user.sub, user.role, userId);
  }

  @Get('health-report')
  healthReport(
    @CurrentUser() user: AuthUser,
    @Query('userId') userId?: string,
  ) {
    return this.clinical.healthReport(user.sub, user.role, userId);
  }

  @Get('vitals')
  listVitals(
    @CurrentUser() user: AuthUser,
    @Query('code') code?: string,
    @Query('limit') limit?: string,
  ) {
    return this.clinical.listVitals(
      user.sub,
      code,
      limit ? Number(limit) : 100,
    );
  }

  @Post('vitals')
  vitals(@CurrentUser() user: AuthUser, @Body() dto: VitalsDto) {
    return this.clinical.addVitals(user.sub, dto.vitals);
  }

  @Post('allergies')
  allergy(@CurrentUser() user: AuthUser, @Body() dto: AllergyDto) {
    return this.clinical.addAllergy(user.sub, dto);
  }

  @AuthRoles(...CLINICAL_ROLES)
  @Post('conditions')
  condition(@CurrentUser() user: AuthUser, @Body() dto: ConditionDto) {
    return this.clinical.addCondition(
      user.sub,
      user.role,
      dto.memberUserId,
      dto,
    );
  }

  @Get('documents')
  documents(@CurrentUser() user: AuthUser) {
    return this.clinical.listDocuments(user.sub);
  }

  @Post('documents')
  document(@CurrentUser() user: AuthUser, @Body() dto: DocumentDto) {
    return this.clinical.uploadDocument(user.sub, dto);
  }

  @Get('documents/:id/file')
  async downloadDocument(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    const file = await this.clinical.resolveDocumentFile(
      user.sub,
      user.role,
      id,
    );
    const stream = createReadStream(file.absolutePath);
    return new StreamableFile(stream, {
      type: file.mimeType,
      disposition: `attachment; filename="${file.fileName.replace(/"/g, '')}"`,
    });
  }

  @Delete('documents/:id')
  deleteDocument(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.clinical.deleteDocument(user.sub, user.role, id);
  }
}
