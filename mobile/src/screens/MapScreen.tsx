import React, { useState, useRef } from 'react';
import { View, StyleSheet, Text, TouchableOpacity, Linking } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle } from 'lucide-react-native';
import { useLocation } from '../context/LocationContext';
import { NativeMapView, NativeMapViewRef } from '../components/MapView';
import { FloatingHeader } from '../components/FloatingHeader';
import { BottomTabBar } from '../components/BottomTabBar';
import { FriendDetailModal } from '../components/FriendDetailModal';
import { PrivacySettingsModal } from '../components/PrivacySettingsModal';
import { FriendsModal } from '../components/FriendsModal';
import { HistoryModal } from '../components/HistoryModal';
import { GPSTransmitterModal } from '../components/GPSTransmitterModal';
import { ProfileModal } from '../components/ProfileModal';

export const MapScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const mapViewRef = useRef<NativeMapViewRef>(null);
  const {
    friendsLocations,
    myLocation,
    myHistory,
    selectedFriend,
    selectFriend,
    locationPermission,
    requestLocationPermission,
  } = useLocation();

  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showFriendsModal, setShowFriendsModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showTransmitterModal, setShowTransmitterModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);

  return (
    <View style={styles.container}>
      {/* Full-screen native Leaflet Map View */}
      <NativeMapView
        ref={mapViewRef}
        friendsLocations={friendsLocations}
        myLocation={myLocation}
        historyTrail={myHistory}
        onSelectFriend={(f) => selectFriend(f)}
      />

      {/* Floating Top Header */}
      <FloatingHeader
        onOpenPrivacy={() => setShowPrivacyModal(true)}
        onOpenProfile={() => setShowProfileModal(true)}
      />

      {/* Location Permission Warning Banner if denied */}
      {locationPermission === 'denied' && (
        <View style={[styles.permissionBanner, { top: insets.top + 64 }]}>
          <AlertTriangle size={20} color="#f59e0b" style={styles.bannerIcon} />
          <View style={styles.bannerContent}>
            <Text style={styles.bannerTitle}>Location Permission Required</Text>
            <Text style={styles.bannerSub}>
              Enable location access to show where you are and share your live position.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.bannerBtn}
            onPress={async () => {
              const granted = await requestLocationPermission();
              if (!granted) {
                Linking.openSettings();
              }
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.bannerBtnText}>Enable</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Floating Bottom Navigation Bar */}
      <BottomTabBar
        onOpenFriends={() => setShowFriendsModal(true)}
        onOpenPrivacy={() => setShowPrivacyModal(true)}
        onOpenHistory={() => setShowHistoryModal(true)}
        onOpenTransmitter={() => setShowTransmitterModal(true)}
      />

      {/* Modals & Sheets */}
      <FriendDetailModal
        friend={selectedFriend}
        onClose={() => selectFriend(null)}
        onLocateFriend={(lat, lng) => mapViewRef.current?.focusLocation(lat, lng)}
      />

      <PrivacySettingsModal
        visible={showPrivacyModal}
        onClose={() => setShowPrivacyModal(false)}
      />

      <FriendsModal
        visible={showFriendsModal}
        onClose={() => setShowFriendsModal(false)}
        onLocateFriend={(friendUserId) => {
          setShowFriendsModal(false);
          const friendLoc = friendsLocations.find((f) => f.userId === friendUserId);
          if (friendLoc) {
            mapViewRef.current?.focusLocation(friendLoc.latitude, friendLoc.longitude);
            selectFriend(friendLoc);
          }
        }}
      />

      <HistoryModal
        visible={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        onFocusTrail={() => mapViewRef.current?.fitTrailBounds()}
      />

      <GPSTransmitterModal
        visible={showTransmitterModal}
        onClose={() => setShowTransmitterModal(false)}
      />

      <ProfileModal
        visible={showProfileModal}
        onClose={() => setShowProfileModal(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16',
    position: 'relative',
  },
  permissionBanner: {
    position: 'absolute',
    left: 16,
    right: 16,
    backgroundColor: 'rgba(30, 41, 59, 0.95)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 90,
  },
  bannerIcon: {
    marginRight: 10,
  },
  bannerContent: {
    flex: 1,
    marginRight: 8,
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#f8fafc',
    marginBottom: 2,
  },
  bannerSub: {
    fontSize: 11,
    color: '#94a3b8',
    lineHeight: 15,
  },
  bannerBtn: {
    backgroundColor: '#6366f1',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  bannerBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
});
