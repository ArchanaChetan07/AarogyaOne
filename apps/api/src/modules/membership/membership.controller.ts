import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { PlanCode } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ADMIN_ROLES, AuthRoles } from '../../common/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MembershipService } from './membership.service';

class SubscribeDto {
  @IsEnum(PlanCode)
  planCode!: PlanCode;
}

class FamilySeatDto {
  @IsString()
  phone!: string;

  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  relationshipToGuardian?: string;

  @IsOptional()
  @IsString()
  dateOfBirth?: string;
}

@Controller('membership')
export class MembershipController {
  constructor(private readonly membership: MembershipService) {}

  @Get('plans')
  plans() {
    return this.membership.listPlans();
  }

  @AuthRoles(...ADMIN_ROLES)
  @Post('plans/sync')
  sync() {
    return this.membership.ensureCatalog();
  }

  @UseGuards(JwtAuthGuard)
  @Post('subscribe')
  subscribe(@CurrentUser() user: AuthUser, @Body() dto: SubscribeDto) {
    return this.membership.subscribe(user.sub, dto.planCode);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':membershipId/family-seats')
  addSeat(
    @CurrentUser() user: AuthUser,
    @Param('membershipId') membershipId: string,
    @Body() dto: FamilySeatDto,
  ) {
    return this.membership.addFamilySeat(
      user.sub,
      membershipId,
      dto.phone,
      dto.name,
      dto.relationshipToGuardian,
      dto.dateOfBirth,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get(':membershipId/family-seats')
  listSeats(
    @CurrentUser() user: AuthUser,
    @Param('membershipId') membershipId: string,
  ) {
    return this.membership
      .assertMembershipOwner(user.sub, membershipId)
      .then(() => this.membership.familySeats(membershipId));
  }
}
