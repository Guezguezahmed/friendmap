import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { FriendshipStatus, SharingMode } from '@prisma/client';

@Injectable()
export class FriendsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService?: RedisService,
  ) {}

  async sendRequest(userId: string, identifier: string) {
    const cleanIdentifier = identifier.toLowerCase().trim();

    const targetUser = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: cleanIdentifier }, { username: cleanIdentifier }],
      },
    });

    if (!targetUser) {
      throw new NotFoundException('User with specified email or username was not found');
    }

    if (targetUser.id === userId) {
      throw new BadRequestException('You cannot send a friend request to yourself');
    }

    // Check existing friendship
    const existingFriendship = await this.prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: userId, addresseeId: targetUser.id },
          { requesterId: targetUser.id, addresseeId: userId },
        ],
      },
    });

    if (existingFriendship) {
      if (existingFriendship.status === FriendshipStatus.ACCEPTED) {
        throw new ConflictException('You are already friends with this user');
      }
      if (existingFriendship.status === FriendshipStatus.PENDING) {
        if (existingFriendship.requesterId === userId) {
          throw new ConflictException('Friend request is already pending');
        } else {
          // If the other person already sent a request, automatically accept it!
          return this.prisma.friendship.update({
            where: { id: existingFriendship.id },
            data: { status: FriendshipStatus.ACCEPTED },
          });
        }
      }
      if (existingFriendship.status === FriendshipStatus.REJECTED) {
        // Reset to pending from current user
        return this.prisma.friendship.update({
          where: { id: existingFriendship.id },
          data: {
            requesterId: userId,
            addresseeId: targetUser.id,
            status: FriendshipStatus.PENDING,
          },
        });
      }
    }

    return this.prisma.friendship.create({
      data: {
        requesterId: userId,
        addresseeId: targetUser.id,
        status: FriendshipStatus.PENDING,
      },
      include: {
        addressee: {
          select: {
            id: true,
            email: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    });
  }

  async acceptRequest(userId: string, requestId: string) {
    const request = await this.prisma.friendship.findUnique({
      where: { id: requestId },
    });

    if (!request || request.addresseeId !== userId) {
      throw new NotFoundException('Friend request not found or unauthorized');
    }

    if (request.status === FriendshipStatus.ACCEPTED) {
      return request;
    }

    if (this.redisService) {
      await Promise.all([
        this.redisService.invalidateUserCache(request.requesterId),
        this.redisService.invalidateUserCache(userId),
      ]);
    }

    return this.prisma.friendship.update({
      where: { id: requestId },
      data: { status: FriendshipStatus.ACCEPTED },
      include: {
        requester: {
          select: {
            id: true,
            email: true,
            username: true,
            avatarUrl: true,
          },
        },
      },
    });
  }

  async rejectRequest(userId: string, requestId: string) {
    const request = await this.prisma.friendship.findUnique({
      where: { id: requestId },
    });

    if (!request || request.addresseeId !== userId) {
      throw new NotFoundException('Friend request not found or unauthorized');
    }

    return this.prisma.friendship.update({
      where: { id: requestId },
      data: { status: FriendshipStatus.REJECTED },
    });
  }

  async removeFriend(userId: string, friendId: string) {
    const friendship = await this.prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: userId, addresseeId: friendId },
          { requesterId: friendId, addresseeId: userId },
        ],
        status: FriendshipStatus.ACCEPTED,
      },
    });

    if (!friendship) {
      throw new NotFoundException('Friendship not found');
    }

    await this.prisma.friendship.delete({
      where: { id: friendship.id },
    });

    if (this.redisService) {
      await Promise.all([
        this.redisService.invalidateUserCache(userId),
        this.redisService.invalidateUserCache(friendId),
      ]);
    }

    return { success: true, message: 'Friend removed successfully' };
  }

  async getFriends(userId: string) {
    const friendships = await this.prisma.friendship.findMany({
      where: {
        OR: [{ requesterId: userId }, { addresseeId: userId }],
        status: FriendshipStatus.ACCEPTED,
      },
      include: {
        requester: {
          select: {
            id: true,
            email: true,
            username: true,
            avatarUrl: true,
            locationSetting: {
              select: {
                mode: true,
                allowList: true,
                blockList: true,
              },
            },
          },
        },
        addressee: {
          select: {
            id: true,
            email: true,
            username: true,
            avatarUrl: true,
            locationSetting: {
              select: {
                mode: true,
                allowList: true,
                blockList: true,
              },
            },
          },
        },
      },
    });

    return friendships.map((f) => {
      const isRequester = f.requesterId === userId;
      const friendUser = isRequester ? f.addressee : f.requester;
      const setting = friendUser.locationSetting;
      const mode = setting?.mode ?? SharingMode.EVERYONE;
      const allowList = setting?.allowList ?? [];
      const blockList = setting?.blockList ?? [];

      let isSharingWithYou = false;
      if (mode === SharingMode.GHOST) {
        isSharingWithYou = false;
      } else if (mode === SharingMode.EVERYONE) {
        isSharingWithYou = true;
      } else if (mode === SharingMode.SELECTED) {
        isSharingWithYou = allowList.includes(userId);
      } else if (mode === SharingMode.EXCEPT) {
        isSharingWithYou = !blockList.includes(userId);
      }

      return {
        friendshipId: f.id,
        user: {
          id: friendUser.id,
          email: friendUser.email,
          username: friendUser.username,
          avatarUrl: friendUser.avatarUrl,
        },
        since: f.updatedAt,
        sharingMode: mode,
        isSharingWithYou,
      };
    });
  }

  async getPendingRequests(userId: string) {
    const [incoming, outgoing] = await Promise.all([
      this.prisma.friendship.findMany({
        where: {
          addresseeId: userId,
          status: FriendshipStatus.PENDING,
        },
        include: {
          requester: {
            select: {
              id: true,
              email: true,
              username: true,
              avatarUrl: true,
            },
          },
        },
      }),
      this.prisma.friendship.findMany({
        where: {
          requesterId: userId,
          status: FriendshipStatus.PENDING,
        },
        include: {
          addressee: {
            select: {
              id: true,
              email: true,
              username: true,
              avatarUrl: true,
            },
          },
        },
      }),
    ]);

    return { incoming, outgoing };
  }
}
