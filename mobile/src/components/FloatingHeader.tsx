import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useLocation } from '../context/LocationContext';
import { Shield, EyeOff, Users, Sparkles, LogOut } from 'lucide-react-native';

interface FloatingHeaderProps {
  onOpenPrivacy: () => void;
  onOpenProfile: () => void;
}

export const FloatingHeader: React.FC<FloatingHeaderProps> = ({
  onOpenPrivacy,
  onOpenProfile,
}) => {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { locationSetting } = useLocation();

  const getPrivacyBadge = () => {
    switch (locationSetting.mode) {
      case 'GHOST':
        return {
          icon: <EyeOff size={14} color="#fca5a5" />,
          label: 'Ghost Mode',
          color: '#ef4444',
          bg: 'rgba(239, 68, 68, 0.15)',
          border: 'rgba(239, 68, 68, 0.3)',
        };
      case 'SELECTED':
        return {
          icon: <Sparkles size={14} color="#c084fc" />,
          label: `${locationSetting.allowList.length} Allowed`,
          color: '#a855f7',
          bg: 'rgba(168, 85, 247, 0.15)',
          border: 'rgba(168, 85, 247, 0.3)',
        };
      case 'EXCEPT':
        return {
          icon: <Shield size={14} color="#fcd34d" />,
          label: `${locationSetting.blockList.length} Blocked`,
          color: '#f59e0b',
          bg: 'rgba(245, 158, 11, 0.15)',
          border: 'rgba(245, 158, 11, 0.3)',
        };
      case 'EVERYONE':
      default:
        return {
          icon: <Users size={14} color="#6ee7b7" />,
          label: 'All Friends',
          color: '#10b981',
          bg: 'rgba(16, 185, 129, 0.15)',
          border: 'rgba(16, 185, 129, 0.3)',
        };
    }
  };

  const badge = getPrivacyBadge();

  return (
    <View style={[styles.container, { top: insets.top + 8 }]}>
      {/* User Profile Pill */}
      <TouchableOpacity
        style={styles.profilePill}
        onPress={onOpenProfile}
        activeOpacity={0.8}
      >
        <Image
          source={{
            uri:
              user?.avatarUrl?.replace('/svg?', '/png?').replace(/\.svg$/, '.png') ||
              `https://api.dicebear.com/7.x/bottts/png?seed=${user?.username || 'user'}`,
          }}
          style={styles.avatar}
        />
        <View style={styles.userTextContainer}>
          <Text style={styles.username} numberOfLines={1}>
            {user?.username || 'Guest'}
          </Text>
          <View style={styles.liveDotRow}>
            <View style={styles.greenPulseDot} />
            <Text style={styles.liveText}>Online</Text>
          </View>
        </View>
      </TouchableOpacity>

      {/* Privacy Mode Badge */}
      <TouchableOpacity
        style={[
          styles.privacyBadge,
          { backgroundColor: badge.bg, borderColor: badge.border },
        ]}
        onPress={onOpenPrivacy}
        activeOpacity={0.8}
      >
        {badge.icon}
        <Text style={[styles.privacyText, { color: badge.color }]} numberOfLines={1}>
          {badge.label}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 50,
  },
  profilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderRadius: 24,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1e293b',
    borderWidth: 1.5,
    borderColor: '#6366f1',
  },
  userTextContainer: {
    marginLeft: 8,
    marginRight: 4,
  },
  username: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    maxWidth: 100,
  },
  liveDotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  greenPulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10b981',
  },
  liveText: {
    color: '#94a3b8',
    fontSize: 10,
    fontWeight: '500',
  },
  privacyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  privacyText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
