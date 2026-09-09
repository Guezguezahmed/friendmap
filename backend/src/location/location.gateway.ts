import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, UsePipes, ValidationPipe } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { LocationService } from './location.service';
import { VisibilityService } from '../visibility/visibility.service';
import { MetricsService } from '../observability/metrics.service';
import { PublishLocationDto } from './dto/publish-location.dto';
import { UpdateLocationSettingsDto } from './dto/update-settings.dto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

interface AuthenticatedSocket extends Socket {
  data: {
    user: {
      id: string;
      email: string;
      username: string;
      avatarUrl: string | null;
    };
  };
}

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
export class LocationGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(LocationGateway.name);

  constructor(
    private readonly authService: AuthService,
    private readonly locationService: LocationService,
    private readonly visibilityService: VisibilityService,
    private readonly metricsService: MetricsService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      // Extract JWT from auth object, authorization header, or query
      const token =
        client.handshake.auth?.token ||
        client.handshake.headers?.authorization?.replace('Bearer ', '') ||
        client.handshake.query?.token;

      if (!token || typeof token !== 'string') {
        this.logger.warn(`Rejected socket connection [${client.id}]: Missing token`);
        client.disconnect();
        return;
      }

      const user = await this.authService.validateToken(token);
      if (!user) {
        this.logger.warn(`Rejected socket connection [${client.id}]: Invalid token`);
        client.disconnect();
        return;
      }

      // Attach user to socket data and track authenticated state
      client.data.user = user;
      client.data.authenticated = true;
      this.metricsService.activeWebsocketGauge.inc();

      // Join user to their dedicated personal room
      const userRoom = `user:${user.id}`;
      client.join(userRoom);

      this.logger.log(`User ${user.username} (${user.id}) connected to socket room ${userRoom}`);

      // Send initial friend positions immediately
      const friendsLocations = await this.locationService.getVisibleFriendsLocations(user.id);
      client.emit('friends:initial_locations', friendsLocations);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Error during socket connection [${client.id}]`, message);
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    if (client.data?.authenticated) {
      this.metricsService.activeWebsocketGauge.dec();
    }
    const user = client.data?.user;
    if (user) {
      this.logger.log(`User ${user.username} (${user.id}) disconnected`);
    }
  }

  @SubscribeMessage('location:publish')
  async handlePublishLocation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: unknown,
  ) {
    const user = client.data?.user;
    if (!user) {
      return { status: 'error', message: 'Unauthorized' };
    }

    // Explicit DTO transformation and validation for WebSocket payloads
    const dto = plainToInstance(PublishLocationDto, data);
    const errors = await validate(dto);
    if (errors.length > 0) {
      const formattedErrors = errors
        .map((e) => Object.values(e.constraints || {}).join(', '))
        .join('; ');
      return { status: 'error', message: `Validation failed: ${formattedErrors}` };
    }

    try {
      const { payload, authorizedViewerIds } = await this.locationService.processLocationUpdate(
        user.id,
        dto,
      );

      // Multicast only to authorized friend rooms (no broadcast-to-all)
      for (const friendId of authorizedViewerIds) {
        this.server.to(`user:${friendId}`).emit('friend:location_update', payload);
      }

      // Echo back acknowledgment to sender
      return {
        status: 'ok',
        timestamp: payload.timestamp,
        viewersCount: authorizedViewerIds.length,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error processing location';
      return { status: 'error', message };
    }
  }

  async broadcastSettingsChange(
    user: { id: string; username: string; avatarUrl: string | null },
    dto: UpdateLocationSettingsDto,
  ) {
    // 1. Get previously authorized viewers
    const previousViewers = await this.visibilityService.getAuthorizedViewerIdsForUser(user.id);

    // 2. Update settings in database
    const updatedSetting = await this.locationService.updateSettings(user.id, dto);

    // 3. Get newly authorized viewers
    const newViewers = await this.visibilityService.getAuthorizedViewerIdsForUser(user.id);
    const newViewersSet = new Set(newViewers);
    const prevViewersSet = new Set(previousViewers);

    // 4. Viewers that were revoked -> immediately revoke their view (<2s requirement)
    if (this.server) {
      for (const prevId of previousViewers) {
        if (!newViewersSet.has(prevId)) {
          this.server.to(`user:${prevId}`).emit('friend:location_revoked', {
            friendId: user.id,
            userId: user.id,
            reason: 'sharing_mode_changed',
          });
        }
      }

      // 5. Newly authorized viewers -> send current cached location immediately if available
      const cachedLoc = await this.locationService.getLatestUserLocation(user.id);

      if (cachedLoc) {
        const payload = {
          userId: user.id,
          username: user.username,
          avatarUrl: user.avatarUrl,
          latitude: cachedLoc.latitude,
          longitude: cachedLoc.longitude,
          accuracy: cachedLoc.accuracy,
          timestamp: cachedLoc.timestamp,
        };

        for (const newId of newViewers) {
          if (!prevViewersSet.has(newId)) {
            this.server.to(`user:${newId}`).emit('friend:location_update', payload);
          }
        }
      }

      // 6. Broadcast updated sharing mode to all friends so their friends list badges update in real time
      const allFriendIds = await this.visibilityService.getAcceptedFriendIds(user.id);
      for (const friendId of allFriendIds) {
        const isSharingWithFriend = newViewersSet.has(friendId);
        this.server.to(`user:${friendId}`).emit('friend:mode_changed', {
          friendId: user.id,
          sharingMode: updatedSetting.mode,
          isSharingWithYou: isSharingWithFriend,
        });
      }
    }

    return updatedSetting;
  }

  /**
   * Called after a friend request is accepted.
   * Pushes each user's latest cached location to the other's socket room
   * so both maps update in real-time without an app restart.
   */
  async broadcastNewFriendship(acceptorId: string, requesterId: string) {
    if (!this.server) return;

    // Fetch each user's DB record (for name/avatar in the payload)
    const [acceptor, requester] = await Promise.all([
      this.locationService.getUserProfile(acceptorId),
      this.locationService.getUserProfile(requesterId),
    ]);

    // Fetch each user's latest cached location
    const [acceptorLoc, requesterLoc] = await Promise.all([
      this.locationService.getLatestUserLocation(acceptorId),
      this.locationService.getLatestUserLocation(requesterId),
    ]);

    // Push requester's location → acceptor's room (they can now see each other)
    if (requesterLoc && requester) {
      const payload = {
        userId: requesterId,
        username: requester.username,
        avatarUrl: requester.avatarUrl,
        latitude: requesterLoc.latitude,
        longitude: requesterLoc.longitude,
        accuracy: requesterLoc.accuracy,
        timestamp: requesterLoc.timestamp,
      };
      this.server.to(`user:${acceptorId}`).emit('friend:location_update', payload);
    }

    // Push acceptor's location → requester's room
    if (acceptorLoc && acceptor) {
      const payload = {
        userId: acceptorId,
        username: acceptor.username,
        avatarUrl: acceptor.avatarUrl,
        latitude: acceptorLoc.latitude,
        longitude: acceptorLoc.longitude,
        accuracy: acceptorLoc.accuracy,
        timestamp: acceptorLoc.timestamp,
      };
      this.server.to(`user:${requesterId}`).emit('friend:location_update', payload);
    }

    // Also notify both users that the other's sharing mode is now active
    // so the friends-list badges update in real time.
    const [acceptorSettings, requesterSettings] = await Promise.all([
      this.locationService.getUserSettings(acceptorId),
      this.locationService.getUserSettings(requesterId),
    ]);

    if (acceptorSettings) {
      const newViewers = await this.visibilityService.getAuthorizedViewerIdsForUser(acceptorId);
      this.server.to(`user:${requesterId}`).emit('friend:mode_changed', {
        friendId: acceptorId,
        sharingMode: acceptorSettings.mode,
        isSharingWithYou: newViewers.includes(requesterId),
      });
    }

    if (requesterSettings) {
      const newViewers = await this.visibilityService.getAuthorizedViewerIdsForUser(requesterId);
      this.server.to(`user:${acceptorId}`).emit('friend:mode_changed', {
        friendId: requesterId,
        sharingMode: requesterSettings.mode,
        isSharingWithYou: newViewers.includes(acceptorId),
      });
    }
  }

  @SubscribeMessage('settings:update')
  async handleSettingsUpdate(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: unknown,
  ) {
    const user = client.data?.user;
    if (!user) {
      return { status: 'error', message: 'Unauthorized' };
    }

    const dto = plainToInstance(UpdateLocationSettingsDto, data);
    const errors = await validate(dto);
    if (errors.length > 0) {
      return { status: 'error', message: 'Invalid settings payload' };
    }

    try {
      const updatedSetting = await this.broadcastSettingsChange(user, dto);
      return { status: 'ok', setting: updatedSetting };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error updating settings';
      return { status: 'error', message };
    }
  }

  @SubscribeMessage('location:refresh')
  async handleRefresh(@ConnectedSocket() client: AuthenticatedSocket) {
    const user = client.data?.user;
    if (!user) return;
    const locations = await this.locationService.getVisibleFriendsLocations(user.id);
    client.emit('friends:initial_locations', locations);
  }
}
