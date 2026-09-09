import { Test, TestingModule } from '@nestjs/testing';
import { SharingMode } from '@prisma/client';
import { VisibilityService, LocationSettingState } from './visibility.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

describe('VisibilityService', () => {
  let service: VisibilityService;

  const mockPrismaService = {
    friendship: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    locationSetting: {
      findUnique: jest.fn(),
    },
  };

  const mockRedisService = {
    getUserFriendsCache: jest.fn().mockResolvedValue(null),
    getUserSettingsCache: jest.fn().mockResolvedValue(null),
    cacheUserFriends: jest.fn().mockResolvedValue(undefined),
    cacheUserSettings: jest.fn().mockResolvedValue(undefined),
    invalidateUserCache: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VisibilityService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: RedisService,
          useValue: mockRedisService,
        },
      ],
    }).compile();

    service = module.get<VisibilityService>(VisibilityService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('evaluateVisibility (Pure logic)', () => {
    const ownerId = 'user-owner';
    const friendA = 'user-friend-a';
    const friendB = 'user-friend-b';
    const stranger = 'user-stranger';

    it('should always allow an owner to view their own location', () => {
      const ghostSetting = {
        mode: SharingMode.GHOST,
        allowList: [],
        blockList: [],
      };
      expect(service.evaluateVisibility(ownerId, ownerId, ghostSetting, false)).toBe(true);
    });

    it('should deny visibility if the viewer is not an accepted friend, regardless of mode', () => {
      const everyoneSetting = {
        mode: SharingMode.EVERYONE,
        allowList: [],
        blockList: [],
      };
      expect(service.evaluateVisibility(ownerId, stranger, everyoneSetting, false)).toBe(false);
    });

    it('should deny visibility when mode is GHOST even for friends', () => {
      const ghostSetting = {
        mode: SharingMode.GHOST,
        allowList: [friendA],
        blockList: [],
      };
      expect(service.evaluateVisibility(ownerId, friendA, ghostSetting, true)).toBe(false);
    });

    it('should allow visibility when mode is EVERYONE for accepted friends', () => {
      const everyoneSetting = {
        mode: SharingMode.EVERYONE,
        allowList: [],
        blockList: [],
      };
      expect(service.evaluateVisibility(ownerId, friendA, everyoneSetting, true)).toBe(true);
      expect(service.evaluateVisibility(ownerId, friendB, everyoneSetting, true)).toBe(true);
    });

    it('should only allow friends on the allowList when mode is SELECTED', () => {
      const selectedSetting = {
        mode: SharingMode.SELECTED,
        allowList: [friendA],
        blockList: [],
      };
      expect(service.evaluateVisibility(ownerId, friendA, selectedSetting, true)).toBe(true);
      expect(service.evaluateVisibility(ownerId, friendB, selectedSetting, true)).toBe(false);
    });

    it('should allow all friends except those in blockList when mode is EXCEPT', () => {
      const exceptSetting = {
        mode: SharingMode.EXCEPT,
        allowList: [],
        blockList: [friendB],
      };
      expect(service.evaluateVisibility(ownerId, friendA, exceptSetting, true)).toBe(true);
      expect(service.evaluateVisibility(ownerId, friendB, exceptSetting, true)).toBe(false);
    });
  });

  describe('filterAuthorizedViewers', () => {
    const friendIds = ['friend-1', 'friend-2', 'friend-3'];

    it('should return empty array for GHOST mode', () => {
      const setting = {
        mode: SharingMode.GHOST,
        allowList: ['friend-1'],
        blockList: [],
      };
      expect(service.filterAuthorizedViewers(friendIds, setting)).toEqual([]);
    });

    it('should return all friends for EVERYONE mode', () => {
      const setting = {
        mode: SharingMode.EVERYONE,
        allowList: [],
        blockList: [],
      };
      expect(service.filterAuthorizedViewers(friendIds, setting)).toEqual(friendIds);
    });

    it('should return only whitelisted friends for SELECTED mode', () => {
      const setting = {
        mode: SharingMode.SELECTED,
        allowList: ['friend-1', 'friend-3'],
        blockList: [],
      };
      expect(service.filterAuthorizedViewers(friendIds, setting)).toEqual(['friend-1', 'friend-3']);
    });

    it('should filter out blacklisted friends for EXCEPT mode', () => {
      const setting = {
        mode: SharingMode.EXCEPT,
        allowList: [],
        blockList: ['friend-2'],
      };
      expect(service.filterAuthorizedViewers(friendIds, setting)).toEqual(['friend-1', 'friend-3']);
    });
  });

  describe('Redis Caching & Invalidation Correctness', () => {
    const ownerId = 'alice-123';
    const bobId = 'bob-456';
    const carolId = 'carol-789';

    it('should use Redis cache directly when hot (cache hit, zero DB queries)', async () => {
      mockRedisService.getUserFriendsCache.mockResolvedValueOnce([bobId, carolId]);
      mockRedisService.getUserSettingsCache.mockResolvedValueOnce({
        mode: SharingMode.SELECTED,
        allowList: [bobId],
        blockList: [],
      });

      const authorized = await service.getAuthorizedViewerIdsForUser(ownerId);

      expect(authorized).toEqual([bobId]);
      expect(mockPrismaService.friendship.findMany).not.toHaveBeenCalled();
      expect(mockPrismaService.locationSetting.findUnique).not.toHaveBeenCalled();
    });

    it('should query Prisma and populate Redis when cache is cold (cache miss)', async () => {
      mockRedisService.getUserFriendsCache.mockResolvedValueOnce(null);
      mockRedisService.getUserSettingsCache.mockResolvedValueOnce(null);

      mockPrismaService.friendship.findMany.mockResolvedValueOnce([
        { requesterId: ownerId, addresseeId: bobId },
        { requesterId: carolId, addresseeId: ownerId },
      ]);
      mockPrismaService.locationSetting.findUnique.mockResolvedValueOnce({
        mode: SharingMode.EVERYONE,
        allowList: [],
        blockList: [],
      });

      const authorized = await service.getAuthorizedViewerIdsForUser(ownerId);

      expect(authorized).toEqual([bobId, carolId]);
      expect(mockPrismaService.friendship.findMany).toHaveBeenCalledTimes(1);
      expect(mockRedisService.cacheUserFriends).toHaveBeenCalledWith(ownerId, [bobId, carolId]);
      expect(mockRedisService.cacheUserSettings).toHaveBeenCalledWith(
        ownerId,
        expect.objectContaining({ mode: SharingMode.EVERYONE }),
      );
    });

    it('should reflect updated settings after cache invalidation (e.g. changing mode from EVERYONE to GHOST)', async () => {
      // 1. Initial State in DB: EVERYONE
      let inMemoryCacheSetting: LocationSettingState | null = {
        mode: SharingMode.EVERYONE,
        allowList: [],
        blockList: [],
      };
      let inMemoryCacheFriends: string[] | null = [bobId, carolId];

      mockRedisService.getUserSettingsCache.mockImplementation(() => Promise.resolve(inMemoryCacheSetting));
      mockRedisService.getUserFriendsCache.mockImplementation(() => Promise.resolve(inMemoryCacheFriends));
      mockRedisService.invalidateUserCache.mockImplementation(async () => {
        inMemoryCacheSetting = null;
        inMemoryCacheFriends = null;
      });

      // Call 1: Sees both Bob and Carol via hot cache
      const viewersBefore = await service.getAuthorizedViewerIdsForUser(ownerId);
      expect(viewersBefore).toEqual([bobId, carolId]);

      // 2. User updates setting to GHOST in database, and invalidates cache
      await mockRedisService.invalidateUserCache(ownerId);
      expect(inMemoryCacheSetting).toBeNull();

      // DB now has GHOST mode
      mockPrismaService.friendship.findMany.mockResolvedValueOnce([
        { requesterId: ownerId, addresseeId: bobId },
        { requesterId: carolId, addresseeId: ownerId },
      ]);
      mockPrismaService.locationSetting.findUnique.mockResolvedValueOnce({
        mode: SharingMode.GHOST,
        allowList: [],
        blockList: [],
      });

      // Call 2: Cache miss triggers fresh DB fetch, immediately returning empty viewers (zero leakage)
      const viewersAfter = await service.getAuthorizedViewerIdsForUser(ownerId);
      expect(viewersAfter).toEqual([]);
      expect(mockPrismaService.locationSetting.findUnique).toHaveBeenCalled();
    });

    it('should reflect removed friends immediately after cache invalidation', async () => {
      // 1. Hot cache initially contains Bob and Carol
      let inMemoryCacheFriends: string[] | null = [bobId, carolId];
      let inMemoryCacheSetting: LocationSettingState | null = {
        mode: SharingMode.EVERYONE,
        allowList: [],
        blockList: [],
      };

      mockRedisService.getUserFriendsCache.mockImplementation(() => Promise.resolve(inMemoryCacheFriends));
      mockRedisService.getUserSettingsCache.mockImplementation(() => Promise.resolve(inMemoryCacheSetting));
      mockRedisService.invalidateUserCache.mockImplementation(async () => {
        inMemoryCacheFriends = null;
        inMemoryCacheSetting = null;
      });

      const viewersBefore = await service.getAuthorizedViewerIdsForUser(ownerId);
      expect(viewersBefore).toEqual([bobId, carolId]);

      // 2. Bob unfriends Alice -> cache is invalidated
      await mockRedisService.invalidateUserCache(ownerId);

      // DB now only returns Carol
      mockPrismaService.friendship.findMany.mockResolvedValueOnce([
        { requesterId: carolId, addresseeId: ownerId },
      ]);
      mockPrismaService.locationSetting.findUnique.mockResolvedValueOnce({
        mode: SharingMode.EVERYONE,
        allowList: [],
        blockList: [],
      });

      const viewersAfter = await service.getAuthorizedViewerIdsForUser(ownerId);
      expect(viewersAfter).toEqual([carolId]);
      expect(viewersAfter).not.toContain(bobId);
    });
  });
});
