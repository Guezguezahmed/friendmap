import {
  Injectable,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService, CachedLocation } from '../redis/redis.service';
import { VisibilityService } from '../visibility/visibility.service';
import { MetricsService } from '../observability/metrics.service';
import { PublishLocationDto } from './dto/publish-location.dto';
import { UpdateLocationSettingsDto } from './dto/update-settings.dto';
import { GeoPoint, validateLocationUpdate } from './utils/speed-check';
import { SharingMode } from '@prisma/client';

export interface LocationBroadcastPayload {
  userId: string;
  username: string;
  avatarUrl: string | null;
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: string;
  serverSentAt?: number;
}

@Injectable()
export class LocationService {
  private readonly logger = new Logger(LocationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly visibilityService: VisibilityService,
    private readonly metricsService: MetricsService,
  ) {}

  async processLocationUpdate(
    userId: string,
    dto: PublishLocationDto,
  ): Promise<{ payload: LocationBroadcastPayload; authorizedViewerIds: string[] }> {
    const startTime = Date.now();
    const timestampDate = new Date(dto.timestamp);
    if (isNaN(timestampDate.getTime())) {
      this.logger.warn(
        JSON.stringify({
          rejectionReason: 'stale_timestamp',
          userId,
          rawTimestamp: dto.timestamp,
        }),
      );
      this.metricsService.locationIngestCounter.inc({ outcome: 'stale_point' });
      throw new BadRequestException('Invalid timestamp format');
    }

    const currentPoint: GeoPoint = {
      latitude: dto.latitude,
      longitude: dto.longitude,
      timestamp: timestampDate,
    };

    // 1. Fetch previous location from Redis hot cache
    const lastLocation = await this.redisService.getLatestLocation(userId);
    let lastPoint: GeoPoint | null = null;
    if (lastLocation) {
      lastPoint = {
        latitude: lastLocation.latitude,
        longitude: lastLocation.longitude,
        timestamp: new Date(lastLocation.timestamp),
      };
    }

    // 2. Anti-spoofing and velocity validation
    const validation = validateLocationUpdate(currentPoint, lastPoint);
    if (!validation.isValid) {
      const outcome = validation.reason?.includes('speed') ? 'spoofed_speed' : 'stale_point';
      this.logger.warn(
        JSON.stringify({
          rejectionReason: outcome,
          userId,
          speedKmh: validation.speedKmh ? parseFloat(validation.speedKmh.toFixed(1)) : null,
          distanceKm: validation.distanceKm ? parseFloat(validation.distanceKm.toFixed(3)) : null,
          timeDeltaSeconds: validation.timeDeltaSeconds || null,
          details: validation.reason,
        }),
      );
      this.metricsService.locationIngestCounter.inc({ outcome });
      throw new BadRequestException(validation.reason || 'Invalid location point');
    }

    // 3. Save hot state to Redis (24h TTL)
    const cachedLocation: CachedLocation = {
      userId,
      latitude: dto.latitude,
      longitude: dto.longitude,
      accuracy: dto.accuracy,
      timestamp: timestampDate.toISOString(),
    };
    await this.redisService.setLatestLocation(userId, cachedLocation);

    // 4. Asynchronously persist to location history (durable table)
    this.prisma.locationHistory
      .create({
        data: {
          userId,
          latitude: dto.latitude,
          longitude: dto.longitude,
          accuracy: dto.accuracy,
          timestamp: timestampDate,
        },
      })
      .catch((err) => {
        this.logger.error(`Error saving location history for user ${userId}`, err.message);
      });

    // 5. Fetch user profile and compute authorized viewers
    const [user, authorizedViewerIds] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { username: true, avatarUrl: true },
      }),
      this.visibilityService.getAuthorizedViewerIdsForUser(userId),
    ]);

    const payload: LocationBroadcastPayload = {
      userId,
      username: user?.username || 'Unknown',
      avatarUrl: user?.avatarUrl || null,
      latitude: dto.latitude,
      longitude: dto.longitude,
      accuracy: dto.accuracy,
      timestamp: cachedLocation.timestamp,
      serverSentAt: Date.now(),
    };

    const durationMs = Date.now() - startTime;
    this.metricsService.locationIngestCounter.inc({ outcome: 'success' });
    this.metricsService.broadcastLatencyHistogram.observe(durationMs);

    return { payload, authorizedViewerIds };
  }

  async getSettings(userId: string) {
    let setting = await this.prisma.locationSetting.findUnique({
      where: { userId },
    });

    if (!setting) {
      setting = await this.prisma.locationSetting.create({
        data: {
          userId,
          mode: SharingMode.EVERYONE,
          allowList: [],
          blockList: [],
        },
      });
    }

    return setting;
  }

  async updateSettings(userId: string, dto: UpdateLocationSettingsDto) {
    const setting = await this.prisma.locationSetting.upsert({
      where: { userId },
      update: {
        mode: dto.mode,
        allowList: dto.allowList || [],
        blockList: dto.blockList || [],
      },
      create: {
        userId,
        mode: dto.mode,
        allowList: dto.allowList || [],
        blockList: dto.blockList || [],
      },
    });

    await this.redisService.invalidateUserCache(userId);

    return setting;
  }

  async getLatestUserLocation(userId: string): Promise<CachedLocation | null> {
    return this.redisService.getLatestLocation(userId);
  }

  async getUserProfile(userId: string): Promise<{ username: string; avatarUrl: string | null } | null> {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { username: true, avatarUrl: true },
    });
  }

  async getUserSettings(userId: string) {
    return this.getSettings(userId);
  }

  /**
   * Returns own 24h history. PRD: "Never anyone else's."
   */
  async getOwnLocationHistory(userId: string, hours: number = 24) {
    const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
    return this.prisma.locationHistory.findMany({
      where: {
        userId,
        timestamp: { gte: cutoff },
      },
      orderBy: { timestamp: 'asc' },
      select: {
        id: true,
        latitude: true,
        longitude: true,
        accuracy: true,
        timestamp: true,
      },
    });
  }

  /**
   * Fetches the current live locations of all friends currently visible to this user.
   */
  async getVisibleFriendsLocations(viewerId: string): Promise<LocationBroadcastPayload[]> {
    // 1. Get all accepted friendships
    const friendships = await this.prisma.friendship.findMany({
      where: {
        OR: [{ requesterId: viewerId }, { addresseeId: viewerId }],
        status: 'ACCEPTED',
      },
      include: {
        requester: {
          select: {
            id: true,
            username: true,
            avatarUrl: true,
            locationSetting: true,
          },
        },
        addressee: {
          select: {
            id: true,
            username: true,
            avatarUrl: true,
            locationSetting: true,
          },
        },
      },
    });

    const visibleFriends: Array<{ id: string; username: string; avatarUrl: string | null }> = [];

    for (const f of friendships) {
      const friend = f.requesterId === viewerId ? f.addressee : f.requester;
      const setting = friend.locationSetting || {
        mode: SharingMode.EVERYONE,
        allowList: [],
        blockList: [],
      };

      const isVisible = this.visibilityService.evaluateVisibility(
        friend.id,
        viewerId,
        {
          mode: setting.mode,
          allowList: setting.allowList,
          blockList: setting.blockList,
        },
        true,
      );

      if (isVisible) {
        visibleFriends.push({
          id: friend.id,
          username: friend.username,
          avatarUrl: friend.avatarUrl,
        });
      }
    }

    if (visibleFriends.length === 0) return [];

    // 2. Fetch hot locations from Redis in bulk
    const friendIds = visibleFriends.map((f) => f.id);
    const locationsMap = await this.redisService.getMultipleLocations(friendIds);

    const result: LocationBroadcastPayload[] = [];
    for (const friend of visibleFriends) {
      let loc = locationsMap[friend.id];
      if (!loc) {
        // Cold-cache fallback: load most recent location from PostgreSQL
        const latestHistory = await this.prisma.locationHistory.findFirst({
          where: { userId: friend.id },
          orderBy: { timestamp: 'desc' },
        });
        if (latestHistory) {
          loc = {
            userId: friend.id,
            latitude: latestHistory.latitude,
            longitude: latestHistory.longitude,
            accuracy: latestHistory.accuracy,
            timestamp: latestHistory.timestamp.toISOString(),
          };
          await this.redisService.setLatestLocation(friend.id, loc);
        }
      }

      if (loc) {
        result.push({
          userId: friend.id,
          username: friend.username,
          avatarUrl: friend.avatarUrl,
          latitude: loc.latitude,
          longitude: loc.longitude,
          accuracy: loc.accuracy,
          timestamp: loc.timestamp,
        });
      }
    }

    return result;
  }
}
