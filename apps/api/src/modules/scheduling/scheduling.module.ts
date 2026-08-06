import { Module } from '@nestjs/common';
import { ComplianceModule } from '../compliance/compliance.module';
import { MembershipModule } from '../membership/membership.module';
import { SchedulingController } from './scheduling.controller';
import { SchedulingService } from './scheduling.service';

@Module({
  imports: [ComplianceModule, MembershipModule],
  controllers: [SchedulingController],
  providers: [SchedulingService],
  exports: [SchedulingService],
})
export class SchedulingModule {}
