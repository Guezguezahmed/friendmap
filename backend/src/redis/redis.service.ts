import { Injectable, OnModuleDestroy, OnModuleInit, Logger } from '@nestjs/common';
import Redis from 'ioredis';

export interface CachedLocation {
  userId: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: string; // ISO string
}

export interface CachedLocationSetting {
  mode: string;
  allowList: string[];
  blockList: string[];
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client!: Redis;
  private readonly logger = new Logger(RedisService.name);
  private readonly LOCATION_TTL_SECONDS = 86400; // 24 hours retention
  private readonly CACHE_TTL_SECONDS = 3600; // 1 hour TTL for relationship caches

  onModuleInit() {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    this.client = new Redis(redisUrl, {
      maxRetriesPerRequest: 3,
      retryStrategy(times) {
        return Math.min(times * 100, 3000);
      },
    });

    this.client.on('connect', () => {
      this.logger.log('Connected to Redis server successfully');
    });

    this.client.on('error', (err) => {
      this.logger.warn(`Redis connection error: ${err.message}`);
    });
  }

  onModuleDestroy() {
    this.client.disconnect();
  }

  getClient(): Redis {
    return this.client;
  }

  private getLocationKey(userId: string): string {
    return `location:last:${userId}`;
  }

  private getFriendsCacheKey(userId: string): string {
    return `cache:friends:${userId}`;
  }

  private getSettingsCacheKey(userId: string): string {
    return `cache:setting:${userId}`;
  }

  // Location Hot State
  async setLatestLocation(userId: string, location: CachedLocation): Promise<void> {
    const key = this.getLocationKey(userId);
    await this.client.set(key, JSON.stringify(location), 'EX', this.LOCATION_TTL_SECONDS);
  }

  async getLatestLocation(userId: string): Promise<CachedLocation | null> {
    const key = this.getLocationKey(userId);
    const data = await this.client.get(key);
    if (!data) return null;
    try {
      return JSON.parse(data) as CachedLocation;
    } catch {
      return null;
    }
  }

  async getMultipleLocations(userIds: string[]): Promise<Record<string, CachedLocation>> {
    if (userIds.length === 0) return {};
    const keys = userIds.map((id) => this.getLocationKey(id));
    const results = await this.client.mget(keys);
    const map: Record<string, CachedLocation> = {};

    userIds.forEach((id, idx) => {
      const data = results[idx];
      if (data) {
        try {
          map[id] = JSON.parse(data) as CachedLocation;
        } catch {
          // Ignore parse errors for corrupted keys
        }
      }
    });

    return map;
  }

  async deleteLocation(userId: string): Promise<void> {
    const key = this.getLocationKey(userId);
    await this.client.del(key);
  }

  // Relationship & Privacy Hot-Path Cache
  async cacheUserFriends(userId: string, friendIds: string[]): Promise<void> {
    const key = this.getFriendsCacheKey(userId);
    await this.client.set(key, JSON.stringify(friendIds), 'EX', this.CACHE_TTL_SECONDS);
  }

  async getUserFriendsCache(userId: string): Promise<string[] | null> {
    const key = this.getFriendsCacheKey(userId);
    const data = await this.client.get(key);
    if (!data) return null;
    try {
      return JSON.parse(data) as string[];
    } catch {
      return null;
    }
  }

  async cacheUserSettings(userId: string, setting: CachedLocationSetting): Promise<void> {
    const key = this.getSettingsCacheKey(userId);
    await this.client.set(key, JSON.stringify(setting), 'EX', this.CACHE_TTL_SECONDS);
  }

  async getUserSettingsCache(userId: string): Promise<CachedLocationSetting | null> {
    const key = this.getSettingsCacheKey(userId);
    const data = await this.client.get(key);
    if (!data) return null;
    try {
      return JSON.parse(data) as CachedLocationSetting;
    } catch {
      return null;
    }
  }

  async invalidateUserCache(userId: string): Promise<void> {
    const keys = [this.getFriendsCacheKey(userId), this.getSettingsCacheKey(userId)];
    await this.client.del(keys);
  }

  async ping(): Promise<boolean> {
    try {
      const res = await this.client.ping();
      return res === 'PONG';
    } catch {
      return false;
    }
  }
}
