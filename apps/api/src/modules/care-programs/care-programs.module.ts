import { Module } from '@nestjs/common';
import { CareProgramsController } from './care-programs.controller';
import { CareProgramsService } from './care-programs.service';

@Module({
  controllers: [CareProgramsController],
  providers: [CareProgramsService],
  exports: [CareProgramsService],
})
export class CareProgramsModule {}
