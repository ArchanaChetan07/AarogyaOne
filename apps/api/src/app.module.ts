import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AuthModule } from './modules/auth/auth.module';
import { BillingModule } from './modules/billing/billing.module';
import { CaregiverModule } from './modules/caregiver/caregiver.module';
import { CareProgramsModule } from './modules/care-programs/care-programs.module';
import { ClinicalModule } from './modules/clinical/clinical.module';
import { ComplianceModule } from './modules/compliance/compliance.module';
import { DiagnosticsModule } from './modules/diagnostics/diagnostics.module';
import { EmployerModule } from './modules/employer/employer.module';
import { HealthModule } from './modules/health/health.module';
import { HomeNursingModule } from './modules/home-nursing/home-nursing.module';
import { IdentityModule } from './modules/identity/identity.module';
import { MembershipModule } from './modules/membership/membership.module';
import { MessagingModule } from './modules/messaging/messaging.module';
import { NetworkModule } from './modules/network/network.module';
import { PharmacyModule } from './modules/pharmacy/pharmacy.module';
import { PublicModule } from './modules/public/public.module';
import { SchedulingModule } from './modules/scheduling/scheduling.module';
import { TriageModule } from './modules/triage/triage.module';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    RedisModule,
    HealthModule,
    PublicModule,
    AuthModule,
    IdentityModule,
    MembershipModule,
    TriageModule,
    SchedulingModule,
    ClinicalModule,
    CareProgramsModule,
    CaregiverModule,
    HomeNursingModule,
    DiagnosticsModule,
    PharmacyModule,
    EmployerModule,
    BillingModule,
    NetworkModule,
    MessagingModule,
    AnalyticsModule,
    ComplianceModule,
  ],
})
export class AppModule {}
