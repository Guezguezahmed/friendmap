import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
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
  selectFriend: (friend: LocationData | null) => void;
  stopViewingFriend: (friendId: string) => void;
  resumeAllViewing: () => void;
  updatePrivacySettings: (mode: SharingMode, allowList?: string[], blockList?: string[]) => Promise<boolean>;
  publishCurrentLocation: (lat: number, lng: number, accuracy?: number, customTime?: string) => Promise<{ success: boolean; message?: string }>;
  fetchHistory: (hours?: number) => Promise<void>;
  clearHistoryTrail: () => void;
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

  // Refresh stale calculation every 3 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 3000);
    return () => clearInterval(timer);
  }, []);

  // Fetch initial settings & REST fallback locations
  useEffect(() => {
    if (user) {
      loadSettings();
      setupSocketListeners();
      loadRestLocations();
    } else {
      setLocationsMap({});
      setStoppedViewingSet(new Set());
      setMyLocation(null);
      setSelectedFriend(null);
    }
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
      const map: Record<string, LocationData> = {};
      for (const loc of res.data) {
        map[loc.userId] = loc;
      }
      setLocationsMap(map);
    } catch (err) {
      console.warn('Failed to load visible friends locations via REST', err);
    }
  };

  const setupSocketListeners = () => {
    socketService.onInitialLocations((locations) => {
      const map: Record<string, LocationData> = {};
      for (const loc of locations) {
        map[loc.userId] = loc;
      }
      setLocationsMap(map);
    });

    socketService.onLocationUpdate((location) => {
      setLocationsMap((prev) => ({
        ...prev,
        [location.userId]: location,
      }));
    });

    socketService.onLocationRevoked((data) => {
      setLocationsMap((prev) => {
        const next = { ...prev };
        delete next[data.friendId];
        return next;
      });
      setSelectedFriend((curr) => (curr?.userId === data.friendId ? null : curr));
    });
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
      // Immediate socket emit for < 2s propagation
      socketService.updateSettings(payload, (res) => {
        if (res?.status === 'ok' && res.setting) {
          setLocationSetting(res.setting);
        }
      });

      const res = await locationApi.updateSettings(payload);
      setLocationSetting(res.data);
      return true;
    } catch {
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

    return new Promise((resolve) => {
      socketService.publishLocation(payload, (res) => {
        if (res?.status === 'ok') {
          setMyLocation(payload);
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
        selectFriend,
        stopViewingFriend,
        resumeAllViewing,
        updatePrivacySettings,
        publishCurrentLocation,
        fetchHistory,
        clearHistoryTrail,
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
