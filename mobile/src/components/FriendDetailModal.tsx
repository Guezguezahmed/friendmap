import React from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, Image } from 'react-native';
import { LocationData } from '../types';
import { useLocation } from '../context/LocationContext';
import { X, EyeOff, Navigation, Clock, ShieldAlert } from 'lucide-react-native';

interface FriendDetailModalProps {
  friend: LocationData | null;
  onClose: () => void;
  onLocateFriend?: (lat: number, lng: number) => void;
}

export const FriendDetailModal: React.FC<FriendDetailModalProps> = ({
  friend,
  onClose,
  onLocateFriend,
}) => {
  const { stopViewingFriend } = useLocation();

  if (!friend) return null;

  const isStale = !!friend.isStale;

  const handleStopViewing = () => {
    stopViewingFriend(friend.userId);
    onClose();
  };

  return (
    <Modal visible={!!friend} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity style={styles.sheet} activeOpacity={1} onPress={(e) => e.stopPropagation()}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.userRow}>
              <Image
                source={{
                  uri: friend.avatarUrl || `https://api.dicebear.com/7.x/bottts/svg?seed=${friend.username}`,
                }}
                style={styles.avatar}
              />
              <View style={styles.userMeta}>
                <Text style={styles.username}>{friend.username}</Text>
                <View style={styles.statusRow}>
                  <View style={[styles.statusDot, { backgroundColor: isStale ? '#f59e0b' : '#10b981' }]} />
                  <Text style={[styles.statusText, { color: isStale ? '#f59e0b' : '#10b981' }]}>
                    {isStale ? 'Stale (>60s silence)' : 'Live Sharing'}
                  </Text>
                </View>
              </View>
            </View>

            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <X size={20} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          {/* Location Information Grid */}
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <View style={styles.infoLabelBox}>
                <Navigation size={14} color="#818cf8" />
                <Text style={styles.infoLabel}>GPS Coordinates:</Text>
              </View>
              <Text style={styles.infoValue}>
                {friend.latitude.toFixed(5)}, {friend.longitude.toFixed(5)}
              </Text>
            </View>

            <View style={styles.infoRow}>
              <View style={styles.infoLabelBox}>
                <ShieldAlert size={14} color="#818cf8" />
                <Text style={styles.infoLabel}>GPS Accuracy:</Text>
              </View>
              <Text style={styles.infoValue}>±{Math.round(friend.accuracy)}m</Text>
            </View>

            <View style={styles.infoRow}>
              <View style={styles.infoLabelBox}>
                <Clock size={14} color="#818cf8" />
                <Text style={styles.infoLabel}>Last Updated:</Text>
              </View>
              <Text style={styles.infoValue}>
                {friend.relativeTime || 'just now'} ({new Date(friend.timestamp).toLocaleTimeString()})
              </Text>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionsRow}>
            {onLocateFriend && (
              <TouchableOpacity
                style={styles.locateBtn}
                onPress={() => {
                  onLocateFriend(friend.latitude, friend.longitude);
                  onClose();
                }}
                activeOpacity={0.8}
              >
                <Navigation size={16} color="#38bdf8" />
                <Text style={styles.locateBtnText}>Focus on Map</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.stopBtn} onPress={handleStopViewing} activeOpacity={0.8}>
              <EyeOff size={16} color="#fca5a5" />
              <Text style={styles.stopBtnText}>Stop Viewing for this session</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(4, 6, 12, 0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 40,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#1e293b',
    borderWidth: 2,
    borderColor: '#6366f1',
  },
  userMeta: {
    marginLeft: 12,
  },
  username: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '800',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    marginRight: 6,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  closeBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  infoCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    marginBottom: 16,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  infoLabelBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  infoLabel: {
    color: '#94a3b8',
    fontSize: 13,
  },
  infoValue: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'column',
    gap: 10,
  },
  locateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    paddingVertical: 14,
    borderRadius: 14,
    gap: 8,
  },
  locateBtnText: {
    color: '#38bdf8',
    fontSize: 14,
    fontWeight: '700',
  },
  stopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    paddingVertical: 14,
    borderRadius: 14,
    gap: 8,
  },
  stopBtnText: {
    color: '#fca5a5',
    fontSize: 14,
    fontWeight: '700',
  },
});
