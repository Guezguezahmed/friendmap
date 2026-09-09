import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  HealthIndicatorResult,
  HealthCheckError,
} from '@nestjs/terminus';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { MetricsService } from './metrics.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly metricsService: MetricsService,
  ) {}

  @Get()
  @HealthCheck()
  async check() {
    return this.health.check([
      async (): Promise<HealthIndicatorResult> => {
        const isUp = await this.prisma.ping();
        if (isUp) {
          return { postgres: { status: 'up' } };
        }
        throw new HealthCheckError('Postgres health check failed', {
          postgres: { status: 'down' },
        });
      },
      async (): Promise<HealthIndicatorResult> => {
        const isUp = await this.redisService.ping();
        if (isUp) {
          return { redis: { status: 'up' } };
        }
        throw new HealthCheckError('Redis health check failed', {
          redis: { status: 'down' },
        });
      },
      async (): Promise<HealthIndicatorResult> => {
        const activeConnections = await this.metricsService.getActiveWebsocketCount();
        return {
          websockets: {
            status: 'up',
            activeConnections,
          },
        };
      },
    ]);
  }
}
