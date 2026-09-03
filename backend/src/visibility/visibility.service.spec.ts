import { Test, TestingModule } from '@nestjs/testing';
import { SharingMode } from '@prisma/client';
import { VisibilityService } from './visibility.service';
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
});
