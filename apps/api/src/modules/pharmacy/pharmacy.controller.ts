import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import {
  AuthRoles,
  CLINICAL_ROLES,
  PARTNER_ROLES,
} from '../../common/auth.decorators';
import { AuthUser, CurrentUser } from '../../common/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PharmacyService } from './pharmacy.service';

class FulfillDto {
  @IsString()
  medicationRequestId!: string;

  @IsOptional()
  @IsString()
  city?: string;
}

class StatusDto {
  @IsString()
  status!: 'ACCEPTED' | 'FULFILLED' | 'FAILED';
}

@Controller('pharmacy')
export class PharmacyController {
  constructor(private readonly pharmacy: PharmacyService) {}

  @AuthRoles(...CLINICAL_ROLES)
  @Post('fulfill')
  fulfill(@Body() dto: FulfillDto) {
    return this.pharmacy.fulfillMedicationRequest(
      dto.medicationRequestId,
      dto.city,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.pharmacy.mine(user.sub);
  }

  @AuthRoles(...PARTNER_ROLES)
  @Get('partner/:partnerId')
  partnerOrders(
    @CurrentUser() user: AuthUser,
    @Param('partnerId') partnerId: string,
  ) {
    return this.pharmacy.listForPartner(user.sub, user.role, partnerId);
  }

  @AuthRoles(...PARTNER_ROLES)
  @Patch('orders/:id/status')
  status(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: StatusDto,
  ) {
    return this.pharmacy.updateStatus(user.sub, user.role, id, dto.status);
  }
}
