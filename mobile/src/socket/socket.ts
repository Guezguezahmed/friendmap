import { io, Socket } from 'socket.io-client';
import { DEFAULT_API_URL } from '../api/client';
import { LocationData, LocationSetting } from '../types';

class MobileSocketService {
  private socket: Socket | null = null;

  connect(token: string) {
    if (this.socket) {
      this.socket.disconnect();
    }

    this.socket = io(DEFAULT_API_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 15,
      reconnectionDelay: 1000,
    });

    this.socket.on('connect', () => {
      console.log('Mobile connected to FriendMap Gateway');
    });

    this.socket.on('connect_error', (err) => {
      console.warn('Socket connect error:', err.message);
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  getSocket(): Socket | null {
    return this.socket;
  }

  publishLocation(
    data: { latitude: number; longitude: number; accuracy: number; timestamp: string },
    callback?: (res: { status: string; message?: string; timestamp?: string }) => void,
  ) {
    if (!this.socket?.connected) return;
    this.socket.emit('location:publish', data, callback);
  }

  updateSettings(
    data: { mode: string; allowList: string[]; blockList: string[] },
    callback?: (res: { status: string; setting?: LocationSetting; message?: string }) => void,
  ) {
    if (!this.socket?.connected) return;
    this.socket.emit('settings:update', data, callback);
  }

  requestRefresh() {
    if (!this.socket?.connected) return;
    this.socket.emit('location:refresh');
  }

  onInitialLocations(callback: (locations: LocationData[]) => void) {
    this.socket?.on('friends:initial_locations', callback);
  }

  onLocationUpdate(callback: (location: LocationData) => void) {
    this.socket?.on('friend:location_update', callback);
  }

  onLocationRevoked(callback: (data: { friendId: string; reason?: string }) => void) {
    this.socket?.on('friend:location_revoked', callback);
  }
}

export const socketService = new MobileSocketService();
