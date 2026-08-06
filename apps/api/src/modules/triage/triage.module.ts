import { Module } from '@nestjs/common';
import { ComplianceModule } from '../compliance/compliance.module';
import { TriageController } from './triage.controller';
import { TriageGateway } from './triage.gateway';
import { TriageService } from './triage.service';

@Module({
  imports: [ComplianceModule],
  controllers: [TriageController],
  providers: [TriageService, TriageGateway],
  exports: [TriageService],
})
export class TriageModule {}
