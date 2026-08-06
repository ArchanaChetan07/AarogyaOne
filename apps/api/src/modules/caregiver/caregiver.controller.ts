import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { PlanCode } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { AuthRoles } from '../../common/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/current-user.decorator';
import { Role } from '@prisma/client';
import { CaregiverService } from './caregiver.service';

class InviteDto {
  @IsString()
  seniorPhone!: string;

  @IsOptional()
  @IsString()
  relationship?: string;
}

class BookDto {
  @IsString()
  slotId!: string;
}

class EnrollDto {
  @IsString()
  protocolCode!: string;
}

class SubscribeDto {
  @IsOptional()
  @IsEnum(PlanCode)
  planCode?: PlanCode;
}

class HomeNurseDto {
  @IsString()
  serviceType!: string;

  @IsString()
  reason!: string;

  @IsString()
  addressLine!: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  taluka?: string;

  @IsOptional()
  @IsString()
  locality?: string;

  @IsOptional()
  @IsString()
  preferredAt?: string;
}

@Controller('caregiver')
export class CaregiverController {
  constructor(private readonly caregiver: CaregiverService) {}

  @AuthRoles(Role.MEMBER, Role.OPS_ADMIN, Role.SUPER_ADMIN)
  @Post('invite')
  invite(@CurrentUser() user: AuthUser, @Body() dto: InviteDto) {
    return this.caregiver.invite(
      user.sub,
      dto.seniorPhone,
      dto.relationship ?? 'child',
    );
  }

  @AuthRoles(Role.MEMBER, Role.OPS_ADMIN, Role.SUPER_ADMIN)
  @Post(':linkId/accept')
  accept(@CurrentUser() user: AuthUser, @Param('linkId') linkId: string) {
    return this.caregiver.accept(user.sub, linkId);
  }

  @AuthRoles(Role.MEMBER, Role.OPS_ADMIN, Role.SUPER_ADMIN)
  @Post(':linkId/revoke')
  revoke(@CurrentUser() user: AuthUser, @Param('linkId') linkId: string) {
    return this.caregiver.revoke(user.sub, linkId);
  }

  @AuthRoles(Role.MEMBER, Role.OPS_ADMIN, Role.SUPER_ADMIN)
  @Get('managing')
  managing(@CurrentUser() user: AuthUser) {
    return this.caregiver.listAsCaregiver(user.sub);
  }

  @AuthRoles(Role.MEMBER, Role.OPS_ADMIN, Role.SUPER_ADMIN)
  @Get('for-me')
  forMe(@CurrentUser() user: AuthUser) {
    return this.caregiver.listAsSenior(user.sub);
  }

  @AuthRoles(Role.MEMBER, Role.OPS_ADMIN, Role.SUPER_ADMIN)
  @Get('context/:seniorMemberId')
  context(
    @CurrentUser() user: AuthUser,
    @Param('seniorMemberId') seniorMemberId: string,
  ) {
    return this.caregiver.context(user.sub, seniorMemberId);
  }

  @AuthRoles(Role.MEMBER, Role.OPS_ADMIN, Role.SUPER_ADMIN)
  @Post('context/:seniorMemberId/enroll')
  enroll(
    @CurrentUser() user: AuthUser,
    @Param('seniorMemberId') seniorMemberId: string,
    @Body() dto: EnrollDto,
  ) {
    return this.caregiver.enrollProtocol(
      user.sub,
      seniorMemberId,
      dto.protocolCode,
    );
  }

  @AuthRoles(Role.MEMBER, Role.OPS_ADMIN, Role.SUPER_ADMIN)
  @Post('context/:seniorMemberId/book')
  book(
    @CurrentUser() user: AuthUser,
    @Param('seniorMemberId') seniorMemberId: string,
    @Body() dto: BookDto,
  ) {
    return this.caregiver.bookSlot(user.sub, seniorMemberId, dto.slotId);
  }

  @AuthRoles(Role.MEMBER, Role.OPS_ADMIN, Role.SUPER_ADMIN)
  @Post('context/:seniorMemberId/subscribe')
  subscribe(
    @CurrentUser() user: AuthUser,
    @Param('seniorMemberId') seniorMemberId: string,
    @Body() dto: SubscribeDto,
  ) {
    return this.caregiver.subscribeSenior(
      user.sub,
      seniorMemberId,
      dto.planCode ?? PlanCode.SENIOR_CARE,
    );
  }

  @AuthRoles(Role.MEMBER, Role.OPS_ADMIN, Role.SUPER_ADMIN)
  @Post('context/:seniorMemberId/home-nursing')
  homeNurse(
    @CurrentUser() user: AuthUser,
    @Param('seniorMemberId') seniorMemberId: string,
    @Body() dto: HomeNurseDto,
  ) {
    return this.caregiver.requestHomeNurse(user.sub, seniorMemberId, dto);
  }

  @AuthRoles(Role.MEMBER, Role.OPS_ADMIN, Role.SUPER_ADMIN)
  @Get('context/:seniorMemberId/home-nursing')
  listHomeNurse(
    @CurrentUser() user: AuthUser,
    @Param('seniorMemberId') seniorMemberId: string,
  ) {
    return this.caregiver.listHomeNurse(user.sub, seniorMemberId);
  }
}
