import { Module } from '@nestjs/common';
import { NearbyService } from './nearby.service';
import { PublicController } from './public.controller';
import { PublicService } from './public.service';

@Module({
  controllers: [PublicController],
  providers: [PublicService, NearbyService],
  exports: [NearbyService],
})
export class PublicModule {}
