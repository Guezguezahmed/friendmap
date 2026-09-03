import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useLocation } from '../context/LocationContext';
import { NativeMapView } from '../components/MapView';
import { FloatingHeader } from '../components/FloatingHeader';
import { BottomTabBar } from '../components/BottomTabBar';
import { FriendDetailModal } from '../components/FriendDetailModal';
import { PrivacySettingsModal } from '../components/PrivacySettingsModal';
import { FriendsModal } from '../components/FriendsModal';
import { HistoryModal } from '../components/HistoryModal';
import { GPSTransmitterModal } from '../components/GPSTransmitterModal';
import { ProfileModal } from '../components/ProfileModal';

export const MapScreen: React.FC = () => {
  const { friendsLocations, myLocation, myHistory, selectedFriend, selectFriend } = useLocation();

  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showFriendsModal, setShowFriendsModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showTransmitterModal, setShowTransmitterModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);

  return (
    <View style={styles.container}>
      {/* Full-screen native Leaflet Map View */}
      <NativeMapView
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
      />

      <PrivacySettingsModal
        visible={showPrivacyModal}
        onClose={() => setShowPrivacyModal(false)}
      />

      <FriendsModal
        visible={showFriendsModal}
        onClose={() => setShowFriendsModal(false)}
      />

      <HistoryModal
        visible={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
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
});
