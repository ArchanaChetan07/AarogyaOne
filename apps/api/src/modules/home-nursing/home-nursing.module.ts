import { Module } from '@nestjs/common';
import { ComplianceModule } from '../compliance/compliance.module';
import { HomeNursingController } from './home-nursing.controller';
import { HomeNursingService } from './home-nursing.service';

@Module({
  imports: [ComplianceModule],
  controllers: [HomeNursingController],
  providers: [HomeNursingService],
  exports: [HomeNursingService],
})
export class HomeNursingModule {}
