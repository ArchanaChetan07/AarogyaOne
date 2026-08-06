import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { HomeVisitStatus, Role } from '@prisma/client';
import { IsOptional, IsString, MinLength } from 'class-validator';
import {
  AuthRoles,
  CARE_ROLES,
} from '../../common/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/current-user.decorator';
import { HomeNursingService } from './home-nursing.service';

class RequestVisitDto {
  @IsString()
  serviceType!: string;

  @IsString()
  @MinLength(5)
  reason!: string;

  @IsString()
  @MinLength(5)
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

class TreatDto {
  @IsOptional()
  @IsString()
  treatmentNotes?: string;

  @IsOptional()
  vitalsJson?: Record<string, string>;
}

const NURSE_ROLES = [
  Role.NURSE,
  Role.CARE_MANAGER,
  Role.OPS_ADMIN,
  Role.SUPER_ADMIN,
] as const;

@Controller('home-nursing')
export class HomeNursingController {
  constructor(private readonly homeNursing: HomeNursingService) {}

  @Get('catalog')
  catalog() {
    return this.homeNursing.catalog();
  }

  @AuthRoles(Role.MEMBER, ...CARE_ROLES, Role.NURSE)
  @Post('request')
  request(@CurrentUser() user: AuthUser, @Body() dto: RequestVisitDto) {
    return this.homeNursing.request(user.sub, user.sub, dto);
  }

  @AuthRoles(Role.MEMBER)
  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.homeNursing.mine(user.sub);
  }

  @AuthRoles(...NURSE_ROLES)
  @Get('queue')
  queue(@Query('city') city?: string) {
    return this.homeNursing.queue(city);
  }

  @AuthRoles(...NURSE_ROLES)
  @Get('my-assignments')
  myAssignments(@CurrentUser() user: AuthUser) {
    return this.homeNursing.myAssignments(user.sub);
  }

  @AuthRoles(...NURSE_ROLES)
  @Post(':id/claim')
  claim(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.homeNursing.claim(user.sub, user.role, id);
  }

  @AuthRoles(...NURSE_ROLES)
  @Post(':id/en-route')
  enRoute(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.homeNursing.transition(
      user.sub,
      user.role,
      id,
      HomeVisitStatus.EN_ROUTE,
    );
  }

  @AuthRoles(...NURSE_ROLES)
  @Post(':id/arrive')
  arrive(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.homeNursing.transition(
      user.sub,
      user.role,
      id,
      HomeVisitStatus.ARRIVED,
    );
  }

  @AuthRoles(...NURSE_ROLES)
  @Post(':id/start-treatment')
  startTreatment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: TreatDto,
  ) {
    return this.homeNursing.transition(
      user.sub,
      user.role,
      id,
      HomeVisitStatus.IN_TREATMENT,
      dto,
    );
  }

  @AuthRoles(...NURSE_ROLES)
  @Post(':id/complete')
  complete(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: TreatDto,
  ) {
    return this.homeNursing.transition(
      user.sub,
      user.role,
      id,
      HomeVisitStatus.COMPLETED,
      dto,
    );
  }

  @AuthRoles(Role.MEMBER, ...NURSE_ROLES)
  @Post(':id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.homeNursing.cancel(user.sub, user.role, id);
  }
}
