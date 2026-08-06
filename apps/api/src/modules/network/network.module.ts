import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ComplianceModule } from '../compliance/compliance.module';
import { ClinicService } from './clinic.service';
import { LicenseService } from './license.service';
import { NetworkController } from './network.controller';
import { NetworkService } from './network.service';

@Module({
  imports: [AuthModule, ComplianceModule],
  controllers: [NetworkController],
  providers: [NetworkService, ClinicService, LicenseService],
  exports: [NetworkService, ClinicService, LicenseService],
})
export class NetworkModule {}
