import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { ADMIN_ROLES, AuthRoles, EMPLOYER_ROLES } from '../../common/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/current-user.decorator';
import { EmployerService } from './employer.service';

class CreateEmployerDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsNumber()
  pePmInr?: number;

  @IsOptional()
  @IsBoolean()
  ssoEnabled?: boolean;

  @IsOptional()
  @IsString()
  ssoIssuer?: string;

  @IsOptional()
  @IsString()
  ssoClientId?: string;
}

class RosterRowDto {
  @IsString()
  employeeId!: string;

  @IsString()
  name!: string;

  @IsString()
  phone!: string;

  @IsOptional()
  @IsString()
  email?: string;
}

class RosterDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RosterRowDto)
  rows!: RosterRowDto[];
}

class InvoiceDto {
  @IsString()
  periodStart!: string;

  @IsString()
  periodEnd!: string;
}

class SsoDto {
  @IsString()
  ssoIssuer!: string;

  @IsString()
  ssoClientId!: string;
}

class RosterEligibleDto {
  @IsBoolean()
  eligible!: boolean;
}

@Controller('employer')
export class EmployerController {
  constructor(private readonly employer: EmployerService) {}

  @AuthRoles(...ADMIN_ROLES)
  @Post()
  create(@Body() dto: CreateEmployerDto) {
    return this.employer.create(dto);
  }

  @AuthRoles(...EMPLOYER_ROLES)
  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.employer.list(user);
  }

  @AuthRoles(...EMPLOYER_ROLES)
  @Get('eligibility')
  eligibility(
    @CurrentUser() user: AuthUser,
    @Query('phone') phone: string,
  ) {
    return this.employer.checkEligibility(user, phone);
  }

  @AuthRoles(...EMPLOYER_ROLES)
  @Get(':id')
  async get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.employer.assertEmployerAccess(user, id);
    return this.employer.get(id);
  }

  @AuthRoles(...EMPLOYER_ROLES)
  @Get(':id/roster')
  async listRoster(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.employer.assertEmployerAccess(user, id);
    return this.employer.listRoster(id);
  }

  @AuthRoles(...EMPLOYER_ROLES)
  @Post(':id/roster')
  async roster(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: RosterDto,
  ) {
    await this.employer.assertEmployerAccess(user, id);
    return this.employer.importRoster(id, dto.rows);
  }

  @AuthRoles(...EMPLOYER_ROLES)
  @Patch(':id/roster/:rowId')
  async setEligible(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('rowId') rowId: string,
    @Body() dto: RosterEligibleDto,
  ) {
    await this.employer.assertEmployerAccess(user, id);
    return this.employer.setRosterEligible(id, rowId, dto.eligible);
  }

  @AuthRoles(...EMPLOYER_ROLES)
  @Get(':id/invoices')
  async listInvoices(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.employer.assertEmployerAccess(user, id);
    return this.employer.listInvoices(id);
  }

  @AuthRoles(...EMPLOYER_ROLES)
  @Post(':id/invoices')
  async invoice(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: InvoiceDto,
  ) {
    await this.employer.assertEmployerAccess(user, id);
    return this.employer.issueInvoice(id, dto.periodStart, dto.periodEnd);
  }

  @AuthRoles(...EMPLOYER_ROLES)
  @Get(':id/utilization')
  async utilization(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.employer.assertEmployerAccess(user, id);
    return this.employer.utilizationReport(id);
  }

  @AuthRoles(...ADMIN_ROLES)
  @Post(':id/sso')
  sso(@Param('id') id: string, @Body() dto: SsoDto) {
    return this.employer.enableSso(id, dto);
  }
}
