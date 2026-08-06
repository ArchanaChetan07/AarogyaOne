import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { AuthRoles, CARE_ROLES } from '../../common/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CareProgramsService } from './care-programs.service';

class EnrollDto {
  @IsString()
  protocolCode!: string;

  @IsOptional()
  @IsString()
  assigneeId?: string;
}

@Controller('care-programs')
@UseGuards(JwtAuthGuard)
export class CareProgramsController {
  constructor(private readonly care: CareProgramsService) {}

  @Get('protocols')
  protocols() {
    return this.care.listProtocols();
  }

  @Post('enroll')
  enroll(@CurrentUser() user: AuthUser, @Body() dto: EnrollDto) {
    return this.care.enroll(user.sub, dto.protocolCode, dto.assigneeId);
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.care.memberPlans(user.sub);
  }

  @AuthRoles(...CARE_ROLES)
  @Get('caseload')
  caseload(@CurrentUser() user: AuthUser) {
    return this.care.caseload(user.sub);
  }

  @AuthRoles(...CARE_ROLES)
  @Post('tasks/:id/complete')
  complete(@Param('id') id: string) {
    return this.care.completeTask(id);
  }

  @AuthRoles(...CARE_ROLES)
  @Get('plans/:id/adherence')
  adherence(@Param('id') id: string) {
    return this.care.adherenceScore(id);
  }
}
