import { Controller, Get, Query } from '@nestjs/common';
import { IsNumber, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import type { OpenPlaceKind } from '@aarogyaone/domain';
import { NearbyService } from './nearby.service';
import { PublicService } from './public.service';

class NearbyQueryDto {
  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  lat?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  lng?: number;

  @IsOptional()
  @IsString()
  kind?: OpenPlaceKind | 'all';

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  radiusKm?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  limit?: number;
}

@Controller('public')
export class PublicController {
  constructor(
    private readonly publicService: PublicService,
    private readonly nearby: NearbyService,
  ) {}

  /** Website + tooling: plans, network, OSS stack, demo counts (no auth). */
  @Get('catalog')
  catalog() {
    return this.publicService.catalog();
  }

  @Get('counts')
  counts() {
    return this.publicService.counts();
  }

  @Get('geography')
  geography() {
    return this.publicService.catalog().then((c) => c.geography);
  }

  /** Place kinds + OSM attribution metadata */
  @Get('nearby/meta')
  nearbyMeta() {
    return this.nearby.kinds();
  }

  /**
   * Nearby clinics / hospitals / doctors / labs / pharmacies.
   * Live OpenStreetMap (Overpass) + AarogyaOne contracted partners.
   */
  @Get('nearby')
  nearbySearch(@Query() q: NearbyQueryDto) {
    return this.nearby.nearby({
      city: q.city,
      lat: q.lat,
      lng: q.lng,
      kind: q.kind,
      radiusKm: q.radiusKm,
      limit: q.limit,
    });
  }
}
