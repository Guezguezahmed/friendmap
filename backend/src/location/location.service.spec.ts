import { Test, TestingModule } from '@nestjs/testing';
import { SharingMode } from '@prisma/client';
import { LocationService } from './location.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { VisibilityService } from '../visibility/visibility.service';
import { MetricsService } from '../observability/metrics.service';
import { UpdateLocationSettingsDto } from './dto/update-settings.dto';

describe('LocationService - Cache Invalidation Wiring', () => {
  let locationService: LocationService;
  let redisService: RedisService;
  let prismaService: PrismaService;

  const mockPrisma = {
    locationSetting: {
      upsert: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  const mockRedis = {
    invalidateUserCache: jest.fn().mockResolvedValue(undefined),
    getLatestLocation: jest.fn(),
    cacheLocation: jest.fn(),
  };

  const mockVisibility = {
    getAuthorizedViewerIdsForUser: jest.fn(),
  };

  const mockMetrics = {
    recordLocationIngest: jest.fn(),
    observeBroadcastLatency: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LocationService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: RedisService, useValue: mockRedis },
        { provide: VisibilityService, useValue: mockVisibility },
        { provide: MetricsService, useValue: mockMetrics },
      ],
    }).compile();

    locationService = module.get<LocationService>(LocationService);
    redisService = module.get<RedisService>(RedisService);
    prismaService = module.get<PrismaService>(PrismaService);
    jest.clearAllMocks();
  });

  describe('updateSettings mutation', () => {
    it('MUST invoke redisService.invalidateUserCache with the updating user ID as a side-effect', async () => {
      const userId = 'alice-user-uuid';
      const dto: UpdateLocationSettingsDto = {
        mode: SharingMode.SELECTED,
        allowList: ['bob-user-uuid'],
        blockList: [],
      };

      mockPrisma.locationSetting.upsert.mockResolvedValueOnce({
        id: 'setting-1',
        userId,
        mode: dto.mode,
        allowList: dto.allowList,
        blockList: dto.blockList,
      });

      // Execute real production method
      const result = await locationService.updateSettings(userId, dto);

      // Verify Prisma mutation ran
      expect(mockPrisma.locationSetting.upsert).toHaveBeenCalledWith({
        where: { userId },
        update: {
          mode: dto.mode,
          allowList: dto.allowList,
          blockList: dto.blockList,
        },
        create: {
          userId,
          mode: dto.mode,
          allowList: dto.allowList,
          blockList: dto.blockList,
        },
      });

      // VERIFY WIRING: redisService.invalidateUserCache was called with the exact userId!
      expect(mockRedis.invalidateUserCache).toHaveBeenCalledTimes(1);
      expect(mockRedis.invalidateUserCache).toHaveBeenCalledWith(userId);

      expect(result.userId).toBe(userId);
      expect(result.mode).toBe(SharingMode.SELECTED);
    });
  });
});
