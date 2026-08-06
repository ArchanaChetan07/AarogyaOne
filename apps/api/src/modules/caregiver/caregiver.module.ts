import { Module } from '@nestjs/common';
import { CareProgramsModule } from '../care-programs/care-programs.module';
import { ComplianceModule } from '../compliance/compliance.module';
import { HomeNursingModule } from '../home-nursing/home-nursing.module';
import { MembershipModule } from '../membership/membership.module';
import { SchedulingModule } from '../scheduling/scheduling.module';
import { CaregiverController } from './caregiver.controller';
import { CaregiverService } from './caregiver.service';

@Module({
  imports: [
    ComplianceModule,
    CareProgramsModule,
    MembershipModule,
    SchedulingModule,
    HomeNursingModule,
  ],
  controllers: [CaregiverController],
  providers: [CaregiverService],
  exports: [CaregiverService],
})
export class CaregiverModule {}
