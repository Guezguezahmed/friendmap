import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  ActivityIndicator,
} from 'react-native';
import { useFriends } from '../context/FriendsContext';
import { X, Users, UserPlus, Check, Trash2, Mail } from 'lucide-react-native';

interface FriendsModalProps {
  visible: boolean;
  onClose: () => void;
}

export const FriendsModal: React.FC<FriendsModalProps> = ({ visible, onClose }) => {
  const {
    friends,
    incomingRequests,
    outgoingRequests,
    allUsers,
    sendRequest,
    acceptRequest,
    rejectRequest,
    removeFriend,
  } = useFriends();

  const [activeTab, setActiveTab] = useState<'friends' | 'requests' | 'add'>('friends');
  const [identifier, setIdentifier] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const handleSend = async () => {
    if (!identifier.trim()) return;
    setIsSending(true);
    setFeedback(null);
    const res = await sendRequest(identifier.trim());
    setIsSending(false);
    if (res.success) {
      setFeedback({ type: 'success', message: `Friend request sent to ${identifier}!` });
      setIdentifier('');
    } else {
      setFeedback({ type: 'error', message: res.message || 'Failed to send request' });
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Users size={20} color="#818cf8" />
              <Text style={styles.title}>Friends & Connections</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <X size={20} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          {/* Navigation Tabs */}
          <View style={styles.tabHeader}>
            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'friends' && styles.tabBtnActive]}
              onPress={() => setActiveTab('friends')}
            >
              <Text style={[styles.tabText, activeTab === 'friends' && styles.tabTextActive]}>
                Friends ({friends.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'requests' && styles.tabBtnActive]}
              onPress={() => setActiveTab('requests')}
            >
              <Text style={[styles.tabText, activeTab === 'requests' && styles.tabTextActive]}>
                Requests {incomingRequests.length > 0 ? `(${incomingRequests.length})` : ''}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'add' && styles.tabBtnActive]}
              onPress={() => setActiveTab('add')}
            >
              <Text style={[styles.tabText, activeTab === 'add' && styles.tabTextActive]}>
                + Add Friend
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            {/* TAB 1: FRIENDS */}
            {activeTab === 'friends' && (
              <View>
                {friends.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyTitle}>No friends yet</Text>
                    <Text style={styles.emptySubtitle}>Tap "+ Add Friend" to connect with others.</Text>
                  </View>
                ) : (
                  friends.map((f) => (
                    <View key={f.friendshipId} style={styles.cardRow}>
                      <Image
                        source={{
                          uri:
                            f.user.avatarUrl ||
                            `https://api.dicebear.com/7.x/bottts/svg?seed=${f.user.username}`,
                        }}
                        style={styles.avatar}
                      />
                      <View style={styles.cardMeta}>
                        <Text style={styles.cardName}>{f.user.username}</Text>
                        <Text style={styles.cardSub}>{f.user.email}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.deleteBtn}
                        onPress={() => removeFriend(f.user.id)}
                      >
                        <Trash2 size={16} color="#fca5a5" />
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* TAB 2: REQUESTS */}
            {activeTab === 'requests' && (
              <View>
                <Text style={styles.sectionHeader}>Incoming Requests</Text>
                {incomingRequests.length === 0 ? (
                  <Text style={styles.noneText}>No pending incoming requests.</Text>
                ) : (
                  incomingRequests.map((req) => (
                    <View key={req.id} style={styles.cardRow}>
                      <Image
                        source={{
                          uri:
                            req.requester?.avatarUrl ||
                            `https://api.dicebear.com/7.x/bottts/svg?seed=${req.requester?.username}`,
                        }}
                        style={styles.avatar}
                      />
                      <View style={styles.cardMeta}>
                        <Text style={styles.cardName}>{req.requester?.username}</Text>
                        <Text style={styles.cardSub}>{req.requester?.email}</Text>
                      </View>
                      <View style={styles.reqActionBtns}>
                        <TouchableOpacity
                          style={styles.acceptBtn}
                          onPress={() => acceptRequest(req.id)}
                        >
                          <Check size={16} color="#fff" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.rejectBtn}
                          onPress={() => rejectRequest(req.id)}
                        >
                          <X size={16} color="#fca5a5" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                )}

                <Text style={[styles.sectionHeader, { marginTop: 16 }]}>Sent Requests</Text>
                {outgoingRequests.length === 0 ? (
                  <Text style={styles.noneText}>No outgoing requests sent.</Text>
                ) : (
                  outgoingRequests.map((req) => (
                    <View key={req.id} style={styles.cardRow}>
                      <Image
                        source={{
                          uri:
                            req.addressee?.avatarUrl ||
                            `https://api.dicebear.com/7.x/bottts/svg?seed=${req.addressee?.username}`,
                        }}
                        style={styles.avatar}
                      />
                      <View style={styles.cardMeta}>
                        <Text style={styles.cardName}>{req.addressee?.username}</Text>
                        <Text style={styles.cardSub}>Waiting for approval...</Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* TAB 3: ADD FRIEND */}
            {activeTab === 'add' && (
              <View>
                <View style={styles.inputContainer}>
                  <TextInput
                    style={styles.input}
                    placeholder="Enter email or username"
                    placeholderTextColor="#64748b"
                    value={identifier}
                    onChangeText={setIdentifier}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    style={[styles.sendBtn, !identifier.trim() && styles.sendBtnDisabled]}
                    onPress={handleSend}
                    disabled={!identifier.trim() || isSending}
                  >
                    {isSending ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <UserPlus size={18} color="#fff" />
                    )}
                  </TouchableOpacity>
                </View>

                {feedback && (
                  <View style={[styles.feedbackBox, feedback.type === 'error' ? styles.feedbackErr : styles.feedbackOk]}>
                    <Text style={feedback.type === 'error' ? styles.feedbackErrText : styles.feedbackOkText}>
                      {feedback.message}
                    </Text>
                  </View>
                )}

                <Text style={[styles.sectionHeader, { marginTop: 14 }]}>Quick Directory</Text>
                {allUsers.map((u) => (
                  <View key={u.id} style={styles.cardRow}>
                    <Image
                      source={{
                        uri:
                          u.avatarUrl ||
                          `https://api.dicebear.com/7.x/bottts/svg?seed=${u.username}`,
                      }}
                      style={styles.avatar}
                    />
                    <View style={styles.cardMeta}>
                      <Text style={styles.cardName}>{u.username}</Text>
                      <Text style={styles.cardSub}>{u.email}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.quickAddBtn}
                      onPress={() => {
                        setIdentifier(u.username);
                      }}
                    >
                      <Text style={styles.quickAddText}>Select</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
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
    marginBottom: 12,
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
  tabHeader: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 12,
    padding: 4,
    marginBottom: 14,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabBtnActive: {
    backgroundColor: '#6366f1',
  },
  tabText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  body: {
    marginBottom: 10,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  emptyTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  emptySubtitle: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 4,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 14,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#1e293b',
    borderWidth: 1.5,
    borderColor: '#6366f1',
  },
  cardMeta: {
    flex: 1,
    marginLeft: 10,
  },
  cardName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  cardSub: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 1,
  },
  deleteBtn: {
    padding: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderRadius: 10,
  },
  sectionHeader: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  noneText: {
    color: '#64748b',
    fontSize: 12,
    marginBottom: 12,
  },
  reqActionBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  acceptBtn: {
    padding: 8,
    backgroundColor: '#10b981',
    borderRadius: 10,
  },
  rejectBtn: {
    padding: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderRadius: 10,
  },
  inputContainer: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  input: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#fff',
    fontSize: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  sendBtn: {
    backgroundColor: '#6366f1',
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.5,
  },
  feedbackBox: {
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  feedbackOk: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
  },
  feedbackOkText: {
    color: '#6ee7b7',
    fontSize: 12,
    fontWeight: '600',
  },
  feedbackErr: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },
  feedbackErrText: {
    color: '#fca5a5',
    fontSize: 12,
    fontWeight: '600',
  },
  quickAddBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  quickAddText: {
    color: '#818cf8',
    fontSize: 12,
    fontWeight: '600',
  },
});
