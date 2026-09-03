import { Test, TestingModule } from '@nestjs/testing';
import { FriendshipStatus } from '@prisma/client';
import { FriendsService } from './friends.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

describe('FriendsService - Cache Invalidation Wiring', () => {
  let friendsService: FriendsService;
  let redisService: RedisService;
  let prismaService: PrismaService;

  const mockPrisma = {
    friendship: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    user: {
      findFirst: jest.fn(),
    },
  };

  const mockRedis = {
    invalidateUserCache: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FriendsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: RedisService, useValue: mockRedis },
      ],
    }).compile();

    friendsService = module.get<FriendsService>(FriendsService);
    redisService = module.get<RedisService>(RedisService);
    prismaService = module.get<PrismaService>(PrismaService);
    jest.clearAllMocks();
  });

  describe('acceptRequest mutation', () => {
    it('MUST invoke redisService.invalidateUserCache for BOTH requester and addressee when accepting a request', async () => {
      const requesterId = 'eve-user-uuid';
      const addresseeId = 'alice-user-uuid';
      const requestId = 'req-123';

      mockPrisma.friendship.findUnique.mockResolvedValueOnce({
        id: requestId,
        requesterId,
        addresseeId,
        status: FriendshipStatus.PENDING,
      });

      mockPrisma.friendship.update.mockResolvedValueOnce({
        id: requestId,
        requesterId,
        addresseeId,
        status: FriendshipStatus.ACCEPTED,
        requester: { id: requesterId, email: 'eve@example.com', username: 'eve' },
      });

      // Call the real production service method
      await friendsService.acceptRequest(addresseeId, requestId);

      // VERIFY WIRING: Invalidation called for BOTH parties so neither side has stale friendship cache
      expect(mockRedis.invalidateUserCache).toHaveBeenCalledTimes(2);
      expect(mockRedis.invalidateUserCache).toHaveBeenCalledWith(requesterId);
      expect(mockRedis.invalidateUserCache).toHaveBeenCalledWith(addresseeId);

      expect(mockPrisma.friendship.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: requestId },
          data: { status: FriendshipStatus.ACCEPTED },
        }),
      );
    });
  });

  describe('removeFriend mutation', () => {
    it('MUST invoke redisService.invalidateUserCache for BOTH parties when a friendship is deleted', async () => {
      const userId = 'alice-user-uuid';
      const friendId = 'bob-user-uuid';
      const friendshipId = 'friendship-456';

      mockPrisma.friendship.findFirst.mockResolvedValueOnce({
        id: friendshipId,
        requesterId: userId,
        addresseeId: friendId,
        status: FriendshipStatus.ACCEPTED,
      });

      mockPrisma.friendship.delete.mockResolvedValueOnce({
        id: friendshipId,
      });

      // Call the real production service method
      await friendsService.removeFriend(userId, friendId);

      // VERIFY WIRING: Invalidation called for BOTH parties
      expect(mockRedis.invalidateUserCache).toHaveBeenCalledTimes(2);
      expect(mockRedis.invalidateUserCache).toHaveBeenCalledWith(userId);
      expect(mockRedis.invalidateUserCache).toHaveBeenCalledWith(friendId);

      expect(mockPrisma.friendship.delete).toHaveBeenCalledWith({
        where: { id: friendshipId },
      });
    });
  });
});
