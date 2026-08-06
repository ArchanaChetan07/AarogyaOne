import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ExclusivityTier, PartnerType, Role } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  ADMIN_ROLES,
  AuthRoles,
  PARTNER_ROLES,
} from '../../common/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/current-user.decorator';
import { ClinicService } from './clinic.service';
import { LicenseService } from './license.service';
import { NetworkService } from './network.service';
import type { LicenseStatus } from '@aarogyaone/domain';

class ClusterDto {
  @IsString()
  city!: string;

  @IsString()
  name!: string;
}

class PartnerDto {
  @IsEnum(PartnerType)
  type!: PartnerType;

  @IsString()
  name!: string;

  @IsString()
  city!: string;

  @IsOptional()
  @IsString()
  clusterId?: string;

  @IsOptional()
  @IsEnum(ExclusivityTier)
  exclusivity?: ExclusivityTier;

  @IsOptional()
  @IsNumber()
  qualityScore?: number;
}

class AuditDto {
  @IsString()
  kind!: string;

  @IsNumber()
  score!: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

class ClinicRegisterDto {
  @IsString()
  clinicName!: string;

  @IsString()
  city!: string;

  @IsOptional()
  @IsString()
  taluka?: string;

  @IsOptional()
  @IsString()
  locality?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsString()
  contactName!: string;

  @IsEmail()
  contactEmail!: string;

  @IsString()
  contactPhone!: string;

  @IsString()
  @MinLength(6)
  password!: string;

  @IsOptional()
  @IsString()
  registrationNo?: string;

  @IsOptional()
  @IsArray()
  specialties?: string[];

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  clusterId?: string;
}

class ClinicProfileDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  contactPhone?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  registrationNo?: string;

  @IsOptional()
  @IsArray()
  specialties?: string[];

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  operatingHours?: Record<string, string>;

  @IsOptional()
  @IsString()
  clusterId?: string;
}

class ClinicDoctorDto {
  @IsString()
  name!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(6)
  password!: string;

  @IsString()
  registrationNo!: string;

  @IsOptional()
  @IsString()
  specialty?: string;
}

class SlotDto {
  @IsString()
  startsAt!: string;

  @IsString()
  endsAt!: string;
}

class PublishSlotsDto {
  @IsString()
  clinicianProfileId!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SlotDto)
  slots!: SlotDto[];
}

class PartnerStatusDto {
  @IsString()
  status!: string;
}

class LicenseSubmitDto {
  @IsString()
  registrationNo!: string;

  @IsOptional()
  @IsString()
  qualification?: string;

  @IsOptional()
  @IsString()
  councilName?: string;

  @IsOptional()
  @IsString()
  nmrId?: string;

  @IsOptional()
  @IsString()
  hprId?: string;

  @IsOptional()
  @IsString()
  specialty?: string;

  @IsOptional()
  @IsString()
  fileName?: string;

  @IsOptional()
  @IsString()
  contentBase64?: string;

  @IsOptional()
  @IsString()
  mimeType?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

class LicenseReviewDto {
  @IsString()
  status!: string;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  nmrId?: string;

  @IsOptional()
  @IsString()
  hprId?: string;
}

@Controller('network')
export class NetworkController {
  constructor(
    private readonly network: NetworkService,
    private readonly clinics: ClinicService,
    private readonly licenses: LicenseService,
  ) {}

  /** Public — clinic self-registration */
  @Post('clinics/register')
  registerClinic(@Body() dto: ClinicRegisterDto) {
    return this.clinics.register(dto);
  }

  /** Public — clusters for registration form */
  @Get('clinics/clusters')
  publicClusters(@Query('city') city?: string) {
    return this.clinics.publicClusters(city);
  }

  /** Public — Karnataka city list for registration / member profile */
  @Get('clinics/cities')
  publicCities() {
    return this.clinics.publicCities();
  }

  @AuthRoles(Role.PARTNER_CLINIC)
  @Get('clinics/me')
  clinicDashboard(@CurrentUser() user: AuthUser) {
    return this.clinics.dashboard(user.sub);
  }

  @AuthRoles(Role.PARTNER_CLINIC)
  @Patch('clinics/me')
  updateClinic(@CurrentUser() user: AuthUser, @Body() dto: ClinicProfileDto) {
    return this.clinics.updateProfile(user.sub, dto);
  }

  @AuthRoles(Role.PARTNER_CLINIC)
  @Get('clinics/me/appointments')
  clinicAppointments(@CurrentUser() user: AuthUser) {
    return this.clinics.listAppointments(user.sub);
  }

  @AuthRoles(Role.PARTNER_CLINIC)
  @Get('clinics/me/slots')
  clinicSlots(@CurrentUser() user: AuthUser) {
    return this.clinics.listSlots(user.sub);
  }

  @AuthRoles(Role.PARTNER_CLINIC)
  @Post('clinics/me/slots')
  publishSlots(@CurrentUser() user: AuthUser, @Body() dto: PublishSlotsDto) {
    return this.clinics.publishSlots(user.sub, dto);
  }

  @AuthRoles(Role.PARTNER_CLINIC)
  @Post('clinics/me/doctors')
  addDoctor(@CurrentUser() user: AuthUser, @Body() dto: ClinicDoctorDto) {
    return this.clinics.addDoctor(user.sub, dto);
  }

  /** Clinic submits doctor license pack for ops review */
  @AuthRoles(Role.PARTNER_CLINIC)
  @Post('clinics/me/doctors/:id/license')
  submitLicense(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: LicenseSubmitDto,
  ) {
    return this.licenses.submitForReview(user.sub, id, dto);
  }

  /** Public meta — verification steps & registry links */
  @Get('licenses/meta')
  licenseMeta() {
    return this.licenses.meta();
  }

  /** Ops queue of doctors needing license review */
  @AuthRoles(...ADMIN_ROLES)
  @Get('licenses/queue')
  licenseQueue(@Query('status') status?: string) {
    return this.licenses.queue(status);
  }

  @AuthRoles(...ADMIN_ROLES)
  @Get('licenses/:id/history')
  licenseHistory(@Param('id') id: string) {
    return this.licenses.history(id);
  }

  /** Ops verify / reject / suspend doctor license */
  @AuthRoles(...ADMIN_ROLES)
  @Patch('licenses/:id')
  reviewLicense(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: LicenseReviewDto,
  ) {
    return this.licenses.review(user.sub, id, {
      status: dto.status as LicenseStatus,
      reason: dto.reason,
      notes: dto.notes,
      nmrId: dto.nmrId,
      hprId: dto.hprId,
    });
  }

  @AuthRoles(...ADMIN_ROLES)
  @Patch('partners/:id/status')
  setPartnerStatus(@Param('id') id: string, @Body() dto: PartnerStatusDto) {
    return this.clinics.setStatus(id, dto.status);
  }

  @AuthRoles(...ADMIN_ROLES)
  @Post('clusters')
  createCluster(@Body() dto: ClusterDto) {
    return this.network.createCluster(dto.city, dto.name);
  }

  @AuthRoles(...ADMIN_ROLES, ...PARTNER_ROLES)
  @Get('clusters')
  clusters(@Query('city') city?: string) {
    return this.network.listClusters(city);
  }

  @AuthRoles(...ADMIN_ROLES)
  @Post('partners')
  createPartner(@Body() dto: PartnerDto) {
    return this.network.createPartner(dto);
  }

  @AuthRoles(...ADMIN_ROLES, ...PARTNER_ROLES)
  @Get('partners')
  async partners(
    @CurrentUser() user: AuthUser,
    @Query('city') city?: string,
    @Query('type') type?: PartnerType,
  ) {
    const isAdmin =
      user.role === Role.OPS_ADMIN || user.role === Role.SUPER_ADMIN;
    if (!isAdmin) {
      const partnerId = await this.network.partnerIdForUser(user.sub);
      if (!partnerId) return [];
      return this.network.listPartners({ partnerId, includeInactive: true });
    }
    return this.network.listPartners({
      city,
      type,
      includeInactive: isAdmin,
    });
  }

  @AuthRoles(...ADMIN_ROLES)
  @Post('partners/:id/audit')
  audit(@Param('id') id: string, @Body() dto: AuditDto) {
    return this.network.recordAuditCheck(id, dto.kind, dto.score, dto.notes);
  }

  @AuthRoles(...ADMIN_ROLES)
  @Get('cities')
  cities() {
    return this.network.cities();
  }
}
