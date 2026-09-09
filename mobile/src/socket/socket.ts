import { io, Socket } from 'socket.io-client';
import { DEFAULT_API_URL } from '../api/client';
import { LocationData, LocationSetting, SharingMode } from '../types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Required: socket.io's .on()/.off() API
// expects (...args: any[]) => void. Using unknown[] causes TS2345 for every typed callback due to
// function parameter contravariance. noImplicitAny does not prohibit explicit any type aliases.
type AnyCallback = (...args: any[]) => void;

class MobileSocketService {
  private socket: Socket | null = null;
  private listeners: Map<string, Set<AnyCallback>> = new Map();

  connect(token: string) {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }

    this.socket = io(DEFAULT_API_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 15,
      reconnectionDelay: 1000,
    });

    // Re-bind all active registered listeners to the newly created socket instance
    for (const [event, callbacks] of this.listeners.entries()) {
      for (const cb of callbacks) {
        this.socket.on(event, cb);
      }
    }

    this.socket.on('connect', () => {
      if (__DEV__) {
        console.log('Mobile connected to FriendMap Gateway');
      }
    });

    this.socket.on('connect_error', (err) => {
      console.warn('Socket connect error:', err.message);
    });
  }

  disconnect(clearListeners = false) {
    if (clearListeners) {
      this.removeAllListeners();
    }
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  getSocket(): Socket | null {
    return this.socket;
  }

  isConnected(): boolean {
    return !!this.socket?.connected;
  }

  private addListener(event: string, callback: AnyCallback) {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(callback);

    if (this.socket) {
      this.socket.on(event, callback);
    }
  }

  private removeListener(event: string, callback: AnyCallback) {
    const set = this.listeners.get(event);
    if (set) {
      set.delete(callback);
      if (set.size === 0) {
        this.listeners.delete(event);
      }
    }
    if (this.socket) {
      this.socket.off(event, callback);
    }
  }

  removeAllListeners() {
    if (this.socket) {
      for (const [event, callbacks] of this.listeners.entries()) {
        for (const cb of callbacks) {
          this.socket.off(event, cb);
        }
      }
    }
    this.listeners.clear();
  }

  publishLocation(
    data: { latitude: number; longitude: number; accuracy: number; timestamp: string },
    callback?: (res: { status: string; message?: string; timestamp?: string }) => void,
  ) {
    if (!this.socket?.connected) return;
    this.socket.emit('location:publish', data, callback);
  }

  async updateSettings(
    data: { mode: string; allowList: string[]; blockList: string[] },
    callbackOrTimeout?:
      | ((res: { status: string; setting?: LocationSetting; message?: string }) => void)
      | number,
  ): Promise<{ status: string; setting?: LocationSetting; message?: string } | null> {
    if (typeof callbackOrTimeout === 'function') {
      if (!this.socket?.connected) return null;
      this.socket.emit('settings:update', data, callbackOrTimeout);
      return null;
    }

    const timeoutMs = typeof callbackOrTimeout === 'number' ? callbackOrTimeout : 3000;
    if (!this.socket?.connected) return null;

    return new Promise((resolve) => {
      let resolved = false;
      const timer = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          resolve(null);
        }
      }, timeoutMs);

      this.socket?.emit(
        'settings:update',
        data,
        (res: { status: string; setting?: LocationSetting; message?: string }) => {
          if (!resolved) {
            resolved = true;
            clearTimeout(timer);
            resolve(res);
          }
        },
      );
    });
  }

  requestRefresh() {
    if (!this.socket?.connected) return;
    this.socket.emit('location:refresh');
  }

  onInitialLocations(callback: (locations: LocationData[]) => void) {
    this.addListener('friends:initial_locations', callback);
  }

  offInitialLocations(callback: (locations: LocationData[]) => void) {
    this.removeListener('friends:initial_locations', callback);
  }

  onLocationUpdate(callback: (location: LocationData) => void) {
    this.addListener('friend:location_update', callback);
  }

  offLocationUpdate(callback: (location: LocationData) => void) {
    this.removeListener('friend:location_update', callback);
  }

  onLocationRevoked(callback: (data: { friendId: string; reason?: string }) => void) {
    this.addListener('friend:location_revoked', callback);
  }

  offLocationRevoked(callback: (data: { friendId: string; reason?: string }) => void) {
    this.removeListener('friend:location_revoked', callback);
  }

  onFriendModeChanged(
    callback: (data: { friendId: string; sharingMode: SharingMode; isSharingWithYou: boolean }) => void,
  ) {
    this.addListener('friend:mode_changed', callback as AnyCallback);
  }

  offFriendModeChanged(
    callback: (data: { friendId: string; sharingMode: SharingMode; isSharingWithYou: boolean }) => void,
  ) {
    this.removeListener('friend:mode_changed', callback as AnyCallback);
  }
}

export const socketService = new MobileSocketService();
