import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { FriendsModule } from './friends/friends.module';
import { VisibilityModule } from './visibility/visibility.module';
import { LocationModule } from './location/location.module';
import { ObservabilityModule } from './observability/observability.module';
import { UserAwareThrottlerGuard } from './common/guards/throttler.guard';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        redact: ['req.headers.authorization'],
        level: process.env.LOG_LEVEL || 'info',
        autoLogging: true,
      },
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: process.env.THROTTLE_LIMIT ? parseInt(process.env.THROTTLE_LIMIT, 10) : 100,
      },
    ]),
    PrismaModule,
    RedisModule,
    AuthModule,
    UsersModule,
    FriendsModule,
    VisibilityModule,
    LocationModule,
    ObservabilityModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: UserAwareThrottlerGuard,
    },
  ],
})
export class AppModule {}
