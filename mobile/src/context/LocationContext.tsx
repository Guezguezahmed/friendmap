import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import * as Location from 'expo-location';
import { HistoryPoint, LocationData, LocationSetting, SharingMode } from '../types';
import { locationApi } from '../api/client';
import { socketService } from '../socket/socket';
import { useAuth } from './AuthContext';

interface LocationContextType {
  friendsLocations: LocationData[];
  myLocation: { latitude: number; longitude: number; accuracy: number; timestamp: string } | null;
  locationSetting: LocationSetting;
  myHistory: HistoryPoint[];
  selectedFriend: LocationData | null;
  stoppedViewingSet: Set<string>;
  isLoadingHistory: boolean;
  isBroadcasting: boolean;
  locationPermission: 'undetermined' | 'granted' | 'denied';
  permissionError: string | null;
  selectFriend: (friend: LocationData | null) => void;
  stopViewingFriend: (friendId: string) => void;
  resumeAllViewing: () => void;
  updatePrivacySettings: (mode: SharingMode, allowList?: string[], blockList?: string[]) => Promise<boolean>;
  publishCurrentLocation: (lat: number, lng: number, accuracy?: number, customTime?: string) => Promise<{ success: boolean; message?: string }>;
  fetchHistory: (hours?: number) => Promise<void>;
  clearHistoryTrail: () => void;
  toggleBroadcasting: () => void;
  requestLocationPermission: () => Promise<boolean>;
}

const LocationContext = createContext<LocationContextType | undefined>(undefined);

export const LocationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [locationsMap, setLocationsMap] = useState<Record<string, LocationData>>({});
  const [stoppedViewingSet, setStoppedViewingSet] = useState<Set<string>>(new Set());
  const [myLocation, setMyLocation] = useState<{ latitude: number; longitude: number; accuracy: number; timestamp: string } | null>(null);
  const [locationSetting, setLocationSetting] = useState<LocationSetting>({
    id: '',
    userId: '',
    mode: 'EVERYONE',
    allowList: [],
    blockList: [],
  });
  const [myHistory, setMyHistory] = useState<HistoryPoint[]>([]);
  const [selectedFriend, setSelectedFriend] = useState<LocationData | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [now, setNow] = useState<number>(Date.now());
  const [isBroadcasting, setIsBroadcasting] = useState<boolean>(true);
  const [locationPermission, setLocationPermission] = useState<'undetermined' | 'granted' | 'denied'>('undetermined');
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const locationSubscriptionRef = useRef<Location.LocationSubscription | null>(null);

  const toggleBroadcasting = () => {
    setIsBroadcasting((prev) => !prev);
  };

  const requestLocationPermission = async (): Promise<boolean> => {
    try {
      setPermissionError(null);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        setLocationPermission('granted');
        return true;
      } else {
        setLocationPermission('denied');
        setPermissionError('Location permission was denied. FriendMap requires location access to share your position with friends.');
        return false;
      }
    } catch (err: unknown) {
      setLocationPermission('denied');
      const msg = err instanceof Error ? err.message : String(err);
      setPermissionError(`Failed to request location permission: ${msg}`);
      return false;
    }
  };

  // Hardware GPS Watcher — runs continuously while app is open and broadcasting is on
  useEffect(() => {
    let isMounted = true;

    async function startHardwareGPS() {
      if (!user) {
        if (locationSubscriptionRef.current) {
          locationSubscriptionRef.current.remove();
          locationSubscriptionRef.current = null;
        }
        return;
      }

      if (!isBroadcasting) {
        if (locationSubscriptionRef.current) {
          locationSubscriptionRef.current.remove();
          locationSubscriptionRef.current = null;
        }
        return;
      }

      try {
        const { status: existingStatus } = await Location.getForegroundPermissionsAsync();
        let granted = existingStatus === 'granted';

        if (!granted) {
          const req = await Location.requestForegroundPermissionsAsync();
          granted = req.status === 'granted';
        }

        if (!granted) {
          if (isMounted) {
            setLocationPermission('denied');
            setPermissionError('Location access is required to share your live position with friends.');
          }
          return;
        }

        if (isMounted) {
          setLocationPermission('granted');
          setPermissionError(null);
        }

        // Get immediate initial position
        try {
          const initial = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          if (isMounted) {
            await publishCurrentLocation(
              initial.coords.latitude,
              initial.coords.longitude,
              initial.coords.accuracy || 10,
            );
          }
        } catch (initErr) {
          console.warn('Initial position acquisition error:', initErr);
        }

        if (!isMounted || !isBroadcasting) return;

        if (locationSubscriptionRef.current) {
          locationSubscriptionRef.current.remove();
          locationSubscriptionRef.current = null;
        }

        // Subscribe to live hardware movement
        const sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 7000,
            distanceInterval: 5,
          },
          async (loc) => {
            if (!isMounted) return;
            await publishCurrentLocation(
              loc.coords.latitude,
              loc.coords.longitude,
              loc.coords.accuracy || 10,
            );
          },
        );

        locationSubscriptionRef.current = sub;
      } catch (err: unknown) {
        if (isMounted) {
          const msg = err instanceof Error ? err.message : String(err);
          setPermissionError(`GPS error: ${msg}`);
        }
      }
    }

    startHardwareGPS();

    return () => {
      isMounted = false;
      if (locationSubscriptionRef.current) {
        locationSubscriptionRef.current.remove();
        locationSubscriptionRef.current = null;
      }
    };
  }, [user, isBroadcasting]);

  // Refresh stale calculation every 3 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  // Periodic REST refresh every 60s as a safety net:
  // catches friends whose socket location_update was missed (tunnel drop, background, etc.)
  useEffect(() => {
    if (!user) return;
    const timer = setInterval(() => {
      loadRestLocations();
    }, 60000);
    return () => clearInterval(timer);
  }, [user]);

  // Fetch initial settings, set up socket listeners with cleanup, & load REST fallback locations
  useEffect(() => {
    // Always clear residual history trail from previous session
    setMyHistory([]);
    if (!user) {
      setLocationsMap({});
      setStoppedViewingSet(new Set());
      setMyLocation(null);
      setSelectedFriend(null);
      return;
    }

    loadSettings();
    loadRestLocations();

    // MERGE into map (never replace wholesale) so that REST and socket data
    // complement each other: whichever arrives last fills in missing friends.
    const handleInitialLocations = (locations: LocationData[]) => {
      setLocationsMap((prev) => {
        const next = { ...prev };
        for (const loc of locations) {
          next[loc.userId] = loc;
        }
        return next;
      });
    };

    const handleLocationUpdate = (location: LocationData) => {
      setLocationsMap((prev) => ({
        ...prev,
        [location.userId]: location,
      }));
    };

    const handleLocationRevoked = (data: { friendId: string; reason?: string }) => {
      setLocationsMap((prev) => {
        const next = { ...prev };
        delete next[data.friendId];
        return next;
      });
      setSelectedFriend((curr) => (curr?.userId === data.friendId ? null : curr));
    };

    // On socket reconnect, re-fetch REST locations to fill any gaps that the
    // reconnection initial_locations event might have missed.
    const handleSocketConnect = () => {
      loadRestLocations();
    };

    const rawSocket = socketService.getSocket();
    rawSocket?.on('connect', handleSocketConnect);

    socketService.onInitialLocations(handleInitialLocations);
    socketService.onLocationUpdate(handleLocationUpdate);
    socketService.onLocationRevoked(handleLocationRevoked);

    return () => {
      socketService.offInitialLocations(handleInitialLocations);
      socketService.offLocationUpdate(handleLocationUpdate);
      socketService.offLocationRevoked(handleLocationRevoked);
      rawSocket?.off('connect', handleSocketConnect);
    };
  }, [user]);

  const loadSettings = async () => {
    try {
      const res = await locationApi.getSettings();
      setLocationSetting(res.data);
    } catch (err) {
      console.warn('Failed to load location settings', err);
    }
  };

  const loadRestLocations = async () => {
    try {
      const res = await locationApi.getVisibleFriends();
      // Merge REST results into the existing map so we never lose entries
      // that came in via socket since the last REST call.
      setLocationsMap((prev) => {
        const next = { ...prev };
        for (const loc of res.data) {
          next[loc.userId] = loc;
        }
        return next;
      });
    } catch (err) {
      console.warn('Failed to load visible friends locations via REST', err);
    }
  };

  // Filtered and enriched list of friends locations (with stale detection)
  const friendsLocations = useMemo(() => {
    const list: LocationData[] = [];
    for (const [userId, loc] of Object.entries(locationsMap)) {
      if (stoppedViewingSet.has(userId)) continue;

      const locTime = new Date(loc.timestamp).getTime();
      const diffSec = Math.max(0, Math.floor((now - locTime) / 1000));
      const isStale = diffSec >= 60; // 60s silence threshold

      let relativeTime = 'just now';
      if (diffSec >= 60) {
        const mins = Math.floor(diffSec / 60);
        relativeTime = `${mins}m ago`;
      } else if (diffSec > 10) {
        relativeTime = `${diffSec}s ago`;
      }

      list.push({
        ...loc,
        isStale,
        relativeTime,
      });
    }
    return list;
  }, [locationsMap, stoppedViewingSet, now]);

  const selectFriend = (friend: LocationData | null) => {
    setSelectedFriend(friend);
  };

  const stopViewingFriend = (friendId: string) => {
    setStoppedViewingSet((prev) => new Set([...prev, friendId]));
    if (selectedFriend?.userId === friendId) {
      setSelectedFriend(null);
    }
  };

  const resumeAllViewing = () => {
    setStoppedViewingSet(new Set());
  };

  const updatePrivacySettings = async (
    mode: SharingMode,
    allowList?: string[],
    blockList?: string[],
  ): Promise<boolean> => {
    const payload = {
      mode,
      allowList: allowList !== undefined ? allowList : locationSetting.allowList,
      blockList: blockList !== undefined ? blockList : locationSetting.blockList,
    };

    try {
      // 1. If socket is connected, update via WebSocket to propagate in <2s and prevent double writes
      if (socketService.isConnected()) {
        const socketRes = await socketService.updateSettings(payload, 3000);
        if (socketRes?.status === 'ok' && socketRes.setting) {
          setLocationSetting(socketRes.setting);
          return true;
        }
      }

      // 2. Fallback to REST when socket is disconnected or failed to acknowledge
      const res = await locationApi.updateSettings(payload);
      setLocationSetting(res.data);
      return true;
    } catch (err) {
      console.warn('Failed to update privacy settings', err);
      return false;
    }
  };

  const publishCurrentLocation = async (
    lat: number,
    lng: number,
    accuracy = 10,
    customTime?: string,
  ): Promise<{ success: boolean; message?: string }> => {
    const timestamp = customTime || new Date().toISOString();
    const payload = { latitude: lat, longitude: lng, accuracy, timestamp };
    setMyLocation(payload);

    const socket = socketService.getSocket();
    if (!socket?.connected) {
      return { success: true, message: 'Updated locally (connecting to gateway)' };
    }

    return new Promise((resolve) => {
      socketService.publishLocation(payload, (res) => {
        if (res?.status === 'ok') {
          resolve({ success: true, message: 'Location verified by server' });
        } else {
          resolve({ success: false, message: res?.message || 'Server rejected location' });
        }
      });
    });
  };

  const fetchHistory = async (hours = 24) => {
    setIsLoadingHistory(true);
    try {
      const res = await locationApi.getOwnHistory(hours);
      setMyHistory(res.data);
    } catch (err) {
      console.warn('Failed to load history', err);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const clearHistoryTrail = () => {
    setMyHistory([]);
  };

  return (
    <LocationContext.Provider
      value={{
        friendsLocations,
        myLocation,
        locationSetting,
        myHistory,
        selectedFriend,
        stoppedViewingSet,
        isLoadingHistory,
        isBroadcasting,
        locationPermission,
        permissionError,
        selectFriend,
        stopViewingFriend,
        resumeAllViewing,
        updatePrivacySettings,
        publishCurrentLocation,
        fetchHistory,
        clearHistoryTrail,
        toggleBroadcasting,
        requestLocationPermission,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
};

export const useLocation = () => {
  const context = useContext(LocationContext);
  if (!context) throw new Error('useLocation must be used within a LocationProvider');
  return context;
};
