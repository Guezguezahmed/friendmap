import { Injectable } from '@nestjs/common';
import { SharingMode } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

export interface LocationSettingState {
  mode: SharingMode;
  allowList: string[];
  blockList: string[];
}

@Injectable()
export class VisibilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService?: RedisService,
  ) {}

  /**
   * Pure evaluation of whether a viewer is permitted to see an owner's location.
   */
  evaluateVisibility(
    ownerId: string,
    viewerId: string,
    setting: LocationSettingState,
    isAcceptedFriend: boolean,
  ): boolean {
    // A user can always view their own location
    if (ownerId === viewerId) {
      return true;
    }

    // Only accepted, bidirectional friends can view location
    if (!isAcceptedFriend) {
      return false;
    }

    switch (setting.mode) {
      case SharingMode.GHOST:
        return false;

      case SharingMode.EVERYONE:
        return true;

      case SharingMode.SELECTED:
        return setting.allowList.includes(viewerId);

      case SharingMode.EXCEPT:
        return !setting.blockList.includes(viewerId);

      default:
        return false;
    }
  }

  /**
   * Returns list of friend IDs who are currently authorized to receive location updates.
   */
  filterAuthorizedViewers(
    acceptedFriendIds: string[],
    setting: LocationSettingState,
  ): string[] {
    switch (setting.mode) {
      case SharingMode.GHOST:
        return [];

      case SharingMode.EVERYONE:
        return [...acceptedFriendIds];

      case SharingMode.SELECTED: {
        const allowSet = new Set(setting.allowList);
        return acceptedFriendIds.filter((id) => allowSet.has(id));
      }

      case SharingMode.EXCEPT: {
        const blockSet = new Set(setting.blockList);
        return acceptedFriendIds.filter((id) => !blockSet.has(id));
      }

      default:
        return [];
    }
  }

  /**
   * Database and cache-backed check for whether a viewer can see an owner.
   */
  async canViewerSeeOwner(viewerId: string, ownerId: string): Promise<boolean> {
    if (viewerId === ownerId) return true;

    // Check friendship
    const friendship = await this.prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: viewerId, addresseeId: ownerId },
          { requesterId: ownerId, addresseeId: viewerId },
        ],
        status: 'ACCEPTED',
      },
    });

    if (!friendship) return false;

    // Check owner setting from cache or DB
    let settingState: LocationSettingState = {
      mode: SharingMode.EVERYONE,
      allowList: [],
      blockList: [],
    };

    if (this.redisService) {
      const cached = await this.redisService.getUserSettingsCache(ownerId);
      if (cached) {
        settingState = {
          mode: cached.mode as SharingMode,
          allowList: cached.allowList,
          blockList: cached.blockList,
        };
        return this.evaluateVisibility(ownerId, viewerId, settingState, true);
      }
    }

    const setting = await this.prisma.locationSetting.findUnique({
      where: { userId: ownerId },
    });

    if (setting) {
      settingState = {
        mode: setting.mode,
        allowList: setting.allowList,
        blockList: setting.blockList,
      };
      if (this.redisService) {
        await this.redisService.cacheUserSettings(ownerId, settingState);
      }
    }

    return this.evaluateVisibility(ownerId, viewerId, settingState, true);
  }

  /**
   * Returns all accepted friend IDs for a user (with Redis caching).
   */
  async getAcceptedFriendIds(userId: string): Promise<string[]> {
    if (this.redisService) {
      const cached = await this.redisService.getUserFriendsCache(userId);
      if (cached) return cached;
    }

    const friendships = await this.prisma.friendship.findMany({
      where: {
        OR: [{ requesterId: userId }, { addresseeId: userId }],
        status: 'ACCEPTED',
      },
      select: {
        requesterId: true,
        addresseeId: true,
      },
    });

    const friendIds = friendships.map((f) =>
      f.requesterId === userId ? f.addresseeId : f.requesterId,
    );

    if (this.redisService) {
      await this.redisService.cacheUserFriends(userId, friendIds);
    }

    return friendIds;
  }

  /**
   * Fetches the owner's active friends and location setting, returning authorized viewer IDs.
   * Utilizes Redis hot-state caching for high-frequency sub-millisecond evaluation.
   */
  async getAuthorizedViewerIdsForUser(ownerId: string): Promise<string[]> {
    let friendIds: string[] | null = null;
    let settingState: LocationSettingState | null = null;

    if (this.redisService) {
      const [cachedFriends, cachedSetting] = await Promise.all([
        this.redisService.getUserFriendsCache(ownerId),
        this.redisService.getUserSettingsCache(ownerId),
      ]);
      friendIds = cachedFriends;
      if (cachedSetting) {
        settingState = {
          mode: cachedSetting.mode as SharingMode,
          allowList: cachedSetting.allowList,
          blockList: cachedSetting.blockList,
        };
      }
    }

    if (!friendIds) {
      friendIds = await this.getAcceptedFriendIds(ownerId);
    }

    if (!settingState) {
      const settingRecord = await this.prisma.locationSetting.findUnique({
        where: { userId: ownerId },
      });

      settingState = settingRecord
        ? {
            mode: settingRecord.mode,
            allowList: settingRecord.allowList,
            blockList: settingRecord.blockList,
          }
        : {
            mode: SharingMode.EVERYONE,
            allowList: [],
            blockList: [],
          };

      if (this.redisService) {
        await this.redisService.cacheUserSettings(ownerId, settingState);
      }
    }

    return this.filterAuthorizedViewers(friendIds, settingState);
  }
}
