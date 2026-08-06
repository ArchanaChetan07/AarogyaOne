import { Controller, Get } from '@nestjs/common';
import { BACKUP_TARGETS, INDIA_REGION } from '@aarogyaone/config';
import { PrismaService } from '../../prisma/prisma.service';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    let db = 'ok';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      db = 'unavailable';
    }
    return {
      status: db === 'ok' ? 'ok' : 'degraded',
      service: 'aarogyaone-api',
      region: INDIA_REGION,
      db,
      backup: BACKUP_TARGETS,
      time: new Date().toISOString(),
    };
  }
}
