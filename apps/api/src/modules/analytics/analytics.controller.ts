import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { ADMIN_ROLES, AuthRoles } from '../../common/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AnalyticsService } from './analytics.service';

class NpsDto {
  @IsInt()
  @Min(0)
  @Max(10)
  score!: number;

  @IsOptional()
  @IsString()
  comment?: string;
}

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @UseGuards(JwtAuthGuard)
  @Post('nps')
  nps(@CurrentUser() user: AuthUser, @Body() dto: NpsDto) {
    return this.analytics.recordNps(user.sub, dto.score, dto.comment);
  }

  @AuthRoles(...ADMIN_ROLES)
  @Get('series-a')
  seriesA() {
    return this.analytics.seriesAPack();
  }

  @AuthRoles(...ADMIN_ROLES)
  @Get('cohorts/margin')
  cohorts() {
    return this.analytics.cohortMargins();
  }
}
