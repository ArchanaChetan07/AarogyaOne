import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import {
  AuthRoles,
  CARE_ROLES,
  CLINICAL_ROLES,
} from '../../common/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SchedulingService } from './scheduling.service';

class SlotDto {
  @IsString()
  startsAt!: string;

  @IsString()
  endsAt!: string;
}

class CreateSlotsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SlotDto)
  slots!: SlotDto[];
}

class BookDto {
  @IsString()
  slotId!: string;

  @IsOptional()
  @IsString()
  triageCaseId?: string;
}

class RescheduleDto {
  @IsString()
  newSlotId!: string;
}

@Controller('scheduling')
@UseGuards(JwtAuthGuard)
export class SchedulingController {
  constructor(private readonly scheduling: SchedulingService) {}

  @AuthRoles(Role.CLINICIAN, ...CARE_ROLES)
  @Post('slots')
  createSlots(@CurrentUser() user: AuthUser, @Body() dto: CreateSlotsDto) {
    return this.scheduling.createSlots(user.sub, dto.slots);
  }

  @Get('specialties')
  specialties() {
    return this.scheduling.listSpecialties();
  }

  @Get('slots')
  listSlots(
    @Query('city') city?: string,
    @Query('specialty') specialty?: string,
  ) {
    return this.scheduling.listOpenSlots(city, specialty);
  }

  @Post('book')
  book(@CurrentUser() user: AuthUser, @Body() dto: BookDto) {
    return this.scheduling.book(user.sub, dto.slotId, dto.triageCaseId);
  }

  @Post('appointments/:id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.scheduling.cancel(user.sub, user.role, id);
  }

  @Post('appointments/:id/reschedule')
  reschedule(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: RescheduleDto,
  ) {
    return this.scheduling.reschedule(user.sub, id, dto.newSlotId);
  }

  @AuthRoles(...CLINICAL_ROLES)
  @Post('appointments/:id/no-show')
  noShow(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.scheduling.markNoShow(user.sub, id);
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.scheduling.myAppointments(user.sub);
  }

  @AuthRoles(Role.CLINICIAN, ...CARE_ROLES)
  @Get('clinician')
  clinician(@CurrentUser() user: AuthUser) {
    return this.scheduling.clinicianSchedule(user.sub);
  }

  @Get('appointments/:id/video-token')
  video(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.scheduling.videoToken(user.sub, user.role, id);
  }
}
