import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Image,
} from 'react-native';
import { useLocation } from '../context/LocationContext';
import { useFriends } from '../context/FriendsContext';
import { SharingMode } from '../types';
import { X, Shield, EyeOff, Users, Sparkles, Check } from 'lucide-react-native';

interface PrivacySettingsModalProps {
  visible: boolean;
  onClose: () => void;
}

export const PrivacySettingsModal: React.FC<PrivacySettingsModalProps> = ({ visible, onClose }) => {
  const { locationSetting, updatePrivacySettings } = useLocation();
  const { friends } = useFriends();

  const [selectedMode, setSelectedMode] = useState<SharingMode>(locationSetting.mode);
  const [allowList, setAllowList] = useState<string[]>([...(locationSetting.allowList || [])]);
  const [blockList, setBlockList] = useState<string[]>([...(locationSetting.blockList || [])]);
  const [isSaving, setIsSaving] = useState(false);

  // Sync local state whenever modal opens or locationSetting changes
  useEffect(() => {
    if (visible) {
      setSelectedMode(locationSetting.mode);
      setAllowList([...(locationSetting.allowList || [])]);
      setBlockList([...(locationSetting.blockList || [])]);
      setIsSaving(false);
    }
  }, [visible, locationSetting]);

  const toggleAllow = (id: string) => {
    setAllowList((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleBlock = (id: string) => {
    setBlockList((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSave = async () => {
    setIsSaving(true);
    await updatePrivacySettings(selectedMode, allowList, blockList);
    setIsSaving(false);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Shield size={20} color="#818cf8" />
              <Text style={styles.title}>Location Privacy</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <X size={20} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          <Text style={styles.subtitle}>
            Changes propagate to active viewers in under 2 seconds.
          </Text>

          <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* 1. GHOST */}
            <TouchableOpacity
              style={[styles.modeCard, selectedMode === 'GHOST' && styles.modeCardActive]}
              onPress={() => setSelectedMode('GHOST')}
              activeOpacity={0.8}
            >
              <View style={styles.modeIconBox}>
                <EyeOff size={22} color={selectedMode === 'GHOST' ? '#818cf8' : '#94a3b8'} />
              </View>
              <View style={styles.modeMeta}>
                <Text style={styles.modeTitle}>👻 Ghost Mode</Text>
                <Text style={styles.modeDesc}>Nobody sees your location. Completely hidden.</Text>
              </View>
              {selectedMode === 'GHOST' && <Check size={18} color="#818cf8" />}
            </TouchableOpacity>

            {/* 2. EVERYONE */}
            <TouchableOpacity
              style={[styles.modeCard, selectedMode === 'EVERYONE' && styles.modeCardActive]}
              onPress={() => setSelectedMode('EVERYONE')}
              activeOpacity={0.8}
            >
              <View style={styles.modeIconBox}>
                <Users size={22} color={selectedMode === 'EVERYONE' ? '#10b981' : '#94a3b8'} />
              </View>
              <View style={styles.modeMeta}>
                <Text style={styles.modeTitle}>👥 All Friends</Text>
                <Text style={styles.modeDesc}>All accepted friends can view your live position.</Text>
              </View>
              {selectedMode === 'EVERYONE' && <Check size={18} color="#10b981" />}
            </TouchableOpacity>

            {/* 3. SELECTED */}
            <TouchableOpacity
              style={[styles.modeCard, selectedMode === 'SELECTED' && styles.modeCardActive]}
              onPress={() => setSelectedMode('SELECTED')}
              activeOpacity={0.8}
            >
              <View style={styles.modeIconBox}>
                <Sparkles size={22} color={selectedMode === 'SELECTED' ? '#818cf8' : '#94a3b8'} />
              </View>
              <View style={styles.modeMeta}>
                <Text style={styles.modeTitle}>✨ Selected Friends Only</Text>
                <Text style={styles.modeDesc}>Only chosen friends on your allow-list see you.</Text>
              </View>
              {selectedMode === 'SELECTED' && <Check size={18} color="#818cf8" />}
            </TouchableOpacity>

            {/* Friends Selector for SELECTED */}
            {selectedMode === 'SELECTED' && (
              <View style={styles.friendPickerBox}>
                <Text style={styles.pickerHeader}>Who CAN see you:</Text>
                {friends.length === 0 ? (
                  <Text style={styles.noFriendsText}>No friends added yet.</Text>
                ) : (
                  friends.map((f) => (
                    <TouchableOpacity
                      key={f.user.id}
                      style={styles.friendRow}
                      onPress={() => toggleAllow(f.user.id)}
                    >
                      <Image
                        source={{
                          uri:
                            f.user.avatarUrl ||
                            `https://api.dicebear.com/7.x/bottts/svg?seed=${f.user.username}`,
                        }}
                        style={styles.tinyAvatar}
                      />
                      <Text style={styles.friendName}>{f.user.username}</Text>
                      <View style={[styles.checkbox, allowList.includes(f.user.id) && styles.checkboxActive]}>
                        {allowList.includes(f.user.id) && <Check size={14} color="#fff" />}
                      </View>
                    </TouchableOpacity>
                  ))
                )}
              </View>
            )}

            {/* 4. EXCEPT */}
            <TouchableOpacity
              style={[styles.modeCard, selectedMode === 'EXCEPT' && styles.modeCardActive]}
              onPress={() => setSelectedMode('EXCEPT')}
              activeOpacity={0.8}
            >
              <View style={styles.modeIconBox}>
                <Shield size={22} color={selectedMode === 'EXCEPT' ? '#f59e0b' : '#94a3b8'} />
              </View>
              <View style={styles.modeMeta}>
                <Text style={styles.modeTitle}>🚫 All Friends Except...</Text>
                <Text style={styles.modeDesc}>All friends see you except your block-list.</Text>
              </View>
              {selectedMode === 'EXCEPT' && <Check size={18} color="#f59e0b" />}
            </TouchableOpacity>

            {/* Friends Selector for EXCEPT */}
            {selectedMode === 'EXCEPT' && (
              <View style={styles.friendPickerBox}>
                <Text style={styles.pickerHeader}>Who to EXCLUDE (cannot see you):</Text>
                {friends.length === 0 ? (
                  <Text style={styles.noFriendsText}>No friends added yet.</Text>
                ) : (
                  friends.map((f) => (
                    <TouchableOpacity
                      key={f.user.id}
                      style={styles.friendRow}
                      onPress={() => toggleBlock(f.user.id)}
                    >
                      <Image
                        source={{
                          uri:
                            f.user.avatarUrl ||
                            `https://api.dicebear.com/7.x/bottts/svg?seed=${f.user.username}`,
                        }}
                        style={styles.tinyAvatar}
                      />
                      <Text style={styles.friendName}>{f.user.username}</Text>
                      <View style={[styles.checkbox, blockList.includes(f.user.id) && styles.checkboxActiveDanger]}>
                        {blockList.includes(f.user.id) && <Check size={14} color="#fff" />}
                      </View>
                    </TouchableOpacity>
                  ))
                )}
              </View>
            )}
          </ScrollView>

          {/* Save Button */}
          <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={isSaving} activeOpacity={0.8}>
            <Text style={styles.saveBtnText}>{isSaving ? 'Applying Changes...' : 'Save Privacy Mode'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(4, 6, 12, 0.7)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 36,
    maxHeight: '85%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '800',
  },
  closeBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  subtitle: {
    color: '#94a3b8',
    fontSize: 12,
    marginBottom: 16,
  },
  scrollContent: {
    marginBottom: 16,
  },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    marginBottom: 10,
  },
  modeCardActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.12)',
    borderColor: '#6366f1',
  },
  modeIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  modeMeta: {
    flex: 1,
  },
  modeTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  modeDesc: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
  },
  friendPickerBox: {
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  pickerHeader: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
  },
  noFriendsText: {
    color: '#64748b',
    fontSize: 12,
    paddingVertical: 6,
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.04)',
  },
  tinyAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginRight: 10,
  },
  friendName: {
    flex: 1,
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '600',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#64748b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: '#6366f1',
    borderColor: '#6366f1',
  },
  checkboxActiveDanger: {
    backgroundColor: '#ef4444',
    borderColor: '#ef4444',
  },
  saveBtn: {
    backgroundColor: '#6366f1',
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
});
