import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFriends } from '../context/FriendsContext';
import { useLocation } from '../context/LocationContext';
import { Users, Shield, Clock, Radio } from 'lucide-react-native';

interface BottomTabBarProps {
  onOpenFriends: () => void;
  onOpenPrivacy: () => void;
  onOpenHistory: () => void;
  onOpenTransmitter: () => void;
}

export const BottomTabBar: React.FC<BottomTabBarProps> = ({
  onOpenFriends,
  onOpenPrivacy,
  onOpenHistory,
  onOpenTransmitter,
}) => {
  const insets = useSafeAreaInsets();
  const { incomingRequests } = useFriends();
  const { isBroadcasting, locationPermission } = useLocation();

  const getGpsStatus = () => {
    if (locationPermission === 'denied') {
      return { color: '#f59e0b', label: 'No GPS' };
    }
    if (!isBroadcasting) {
      return { color: '#94a3b8', label: 'Paused' };
    }
    return { color: '#10b981', label: 'Live GPS' };
  };

  const gpsStatus = getGpsStatus();

  return (
    <View style={[styles.wrapper, { bottom: Math.max(insets.bottom + 8, 16) }]}>
      <View style={styles.container}>
        {/* Friends Tab */}
        <TouchableOpacity
          style={styles.tabItem}
          onPress={onOpenFriends}
          activeOpacity={0.7}
        >
          <View style={styles.iconBox}>
            <Users size={22} color="#f8fafc" />
            {incomingRequests.length > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{incomingRequests.length}</Text>
              </View>
            )}
          </View>
          <Text style={styles.tabLabel}>Friends</Text>
        </TouchableOpacity>

        {/* Privacy Tab */}
        <TouchableOpacity
          style={styles.tabItem}
          onPress={onOpenPrivacy}
          activeOpacity={0.7}
        >
          <Shield size={22} color="#818cf8" />
          <Text style={styles.tabLabel}>Privacy</Text>
        </TouchableOpacity>

        {/* History Trail Tab */}
        <TouchableOpacity
          style={styles.tabItem}
          onPress={onOpenHistory}
          activeOpacity={0.7}
        >
          <Clock size={22} color="#f8fafc" />
          <Text style={styles.tabLabel}>24h Trail</Text>
        </TouchableOpacity>

        {/* GPS Transmitter Tab */}
        <TouchableOpacity
          style={styles.tabItem}
          onPress={onOpenTransmitter}
          activeOpacity={0.7}
        >
          <View style={styles.transmitterIconBox}>
            <Radio size={20} color={gpsStatus.color} />
            <View style={[styles.greenDot, { backgroundColor: gpsStatus.color }]} />
          </View>
          <Text style={[styles.tabLabel, { color: gpsStatus.color }]}>{gpsStatus.label}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 20,
    right: 20,
    alignItems: 'center',
    zIndex: 100,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    maxWidth: 400,
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 32,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 10,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  iconBox: {
    position: 'relative',
  },
  transmitterIconBox: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  greenDot: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10b981',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    backgroundColor: '#ef4444',
    borderRadius: 9,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  tabLabel: {
    color: '#cbd5e1',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
});
