import React, { useState, useMemo, useEffect } from 'react';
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
  Alert,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFriends } from '../context/FriendsContext';
import { SharingMode } from '../types';
import {
  X,
  Users,
  UserPlus,
  Check,
  Trash2,
  Search,
  Clock,
  AlertCircle,
  Inbox,
  UserX,
  EyeOff,
  Sparkles,
  Shield,
} from 'lucide-react-native';

interface FriendsModalProps {
  visible: boolean;
  onClose: () => void;
  onLocateFriend?: (friendUserId: string) => void;
}

const UserAvatar: React.FC<{ avatarUrl?: string | null; username?: string; size?: number }> = ({
  avatarUrl,
  username = 'U',
  size = 38,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const initial = (username || 'U').charAt(0).toUpperCase();

  const resolvedUri = useMemo(() => {
    if (!avatarUrl) {
      return `https://api.dicebear.com/7.x/bottts/png?seed=${encodeURIComponent(username)}`;
    }
    if (avatarUrl.includes('/svg?')) {
      return avatarUrl.replace('/svg?', '/png?');
    }
    return avatarUrl;
  }, [avatarUrl, username]);

  if (imgFailed || !resolvedUri) {
    return (
      <View
        style={[
          styles.avatarFallback,
          { width: size, height: size, borderRadius: size / 2 },
        ]}
      >
        <Text style={[styles.avatarFallbackText, { fontSize: size * 0.42 }]}>{initial}</Text>
      </View>
    );
  }

  return (
    <Image
      source={{ uri: resolvedUri }}
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}
      onError={() => setImgFailed(true)}
    />
  );
};

const FriendModeBadge: React.FC<{
  mode?: SharingMode;
  isSharingWithYou?: boolean;
}> = ({ mode = 'EVERYONE', isSharingWithYou = true }) => {
  switch (mode) {
    case 'GHOST':
      return (
        <View style={[styles.modeBadge, styles.badgeGhost]}>
          <EyeOff size={11} color="#94a3b8" />
          <Text style={[styles.modeBadgeText, styles.textGhost]}>Ghost</Text>
        </View>
      );
    case 'EVERYONE':
      return (
        <View style={[styles.modeBadge, styles.badgeEveryone]}>
          <Users size={11} color="#34d399" />
          <Text style={[styles.modeBadgeText, styles.textEveryone]}>All Friends</Text>
        </View>
      );
    case 'SELECTED':
      return (
        <View
          style={[
            styles.modeBadge,
            isSharingWithYou ? styles.badgeSelected : styles.badgeMuted,
          ]}
        >
          <Sparkles size={11} color={isSharingWithYou ? '#818cf8' : '#94a3b8'} />
          <Text
            style={[
              styles.modeBadgeText,
              isSharingWithYou ? styles.textSelected : styles.textMuted,
            ]}
          >
            {isSharingWithYou ? 'Selected' : 'Hidden'}
          </Text>
        </View>
      );
    case 'EXCEPT':
      return (
        <View
          style={[
            styles.modeBadge,
            isSharingWithYou ? styles.badgeExcept : styles.badgeMuted,
          ]}
        >
          <Shield size={11} color={isSharingWithYou ? '#f59e0b' : '#ef4444'} />
          <Text
            style={[
              styles.modeBadgeText,
              isSharingWithYou ? styles.textExcept : styles.textDanger,
            ]}
          >
            {isSharingWithYou ? 'Except' : 'Excluded'}
          </Text>
        </View>
      );
    default:
      return null;
  }
};

export const FriendsModal: React.FC<FriendsModalProps> = ({ visible, onClose, onLocateFriend }) => {
  const insets = useSafeAreaInsets();
  const {
    friends,
    incomingRequests,
    outgoingRequests,
    allUsers,
    error: contextError,
    fetchFriends,
    fetchRequests,
    fetchAllUsers,
    sendRequest,
    acceptRequest,
    rejectRequest,
    removeFriend,
  } = useFriends();

  const [activeTab, setActiveTab] = useState<'friends' | 'requests' | 'add'>('friends');
  const [identifier, setIdentifier] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendingUserId, setSendingUserId] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (visible) {
      fetchFriends();
      fetchRequests();
    }
  }, [visible]);

  const onRefresh = async () => {
    setIsRefreshing(true);
    setFeedback(null);
    try {
      await Promise.all([fetchFriends(), fetchRequests(), fetchAllUsers()]);
    } catch {
      // Error handled by context
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleClose = () => {
    setIdentifier('');
    setFeedback(null);
    setProcessingId(null);
    onClose();
  };

  const handleSend = async (targetIdentifier?: string) => {
    const target = (targetIdentifier || identifier).trim();
    if (!target || isSending) return;
    setIsSending(true);
    setFeedback(null);
    const res = await sendRequest(target);
    setIsSending(false);
    setSendingUserId(null);
    if (res.success) {
      setFeedback({ type: 'success', message: `Friend request sent to ${target}!` });
      if (!targetIdentifier) setIdentifier('');
    } else {
      setFeedback({ type: 'error', message: res.message || 'Failed to send request' });
    }
  };

  const handleAccept = async (requestId: string) => {
    if (processingId) return;
    setProcessingId(requestId);
    setFeedback(null);
    const ok = await acceptRequest(requestId);
    setProcessingId(null);
    if (!ok) {
      setFeedback({ type: 'error', message: 'Failed to accept request. Please check connection.' });
    }
  };

  const handleReject = async (requestId: string) => {
    if (processingId) return;
    setProcessingId(requestId);
    setFeedback(null);
    const ok = await rejectRequest(requestId);
    setProcessingId(null);
    if (!ok) {
      setFeedback({ type: 'error', message: 'Failed to decline request. Please check connection.' });
    }
  };

  const handleRemove = (friendUserId: string, username: string) => {
    if (processingId) return;
    Alert.alert(
      'Remove Friend',
      `Are you sure you want to remove ${username} from your friends list?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setProcessingId(friendUserId);
            const ok = await removeFriend(friendUserId);
            setProcessingId(null);
            if (!ok) {
              setFeedback({ type: 'error', message: `Could not remove ${username}. Please check connection.` });
            }
          },
        },
      ],
    );
  };

  const filteredDirectory = useMemo(() => {
    const q = identifier.trim().toLowerCase();
    if (!q) return allUsers;
    return allUsers.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q),
    );
  }, [allUsers, identifier]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 20) + 16 },
            activeTab === 'add' && styles.sheetFixed,
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Users size={20} color="#818cf8" />
              <Text style={styles.title}>Friends & Connections</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={handleClose}>
              <X size={20} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          {/* Error Banner if context error exists */}
          {contextError && (
            <View style={styles.errorBanner}>
              <AlertCircle size={16} color="#fca5a5" />
              <Text style={styles.errorBannerText} numberOfLines={2}>
                {contextError}
              </Text>
            </View>
          )}

          {/* Navigation Tabs */}
          <View style={styles.tabHeader}>
            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'friends' && styles.tabBtnActive]}
              onPress={() => {
                setActiveTab('friends');
                setFeedback(null);
              }}
            >
              <Text style={[styles.tabText, activeTab === 'friends' && styles.tabTextActive]}>
                Friends ({friends.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'requests' && styles.tabBtnActive]}
              onPress={() => {
                setActiveTab('requests');
                setFeedback(null);
              }}
            >
              <Text style={[styles.tabText, activeTab === 'requests' && styles.tabTextActive]}>
                Requests {incomingRequests.length > 0 ? `(${incomingRequests.length})` : ''}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'add' && styles.tabBtnActive]}
              onPress={() => {
                setActiveTab('add');
                setFeedback(null);
              }}
            >
              <Text style={[styles.tabText, activeTab === 'add' && styles.tabTextActive]}>
                + Add Friend
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={[styles.body, activeTab === 'add' && styles.bodyFixed]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={onRefresh}
                tintColor="#6366f1"
                colors={['#6366f1']}
              />
            }
          >
            {/* Feedback notification toast */}
            {feedback && (
              <View
                style={[
                  styles.feedbackBox,
                  feedback.type === 'error' ? styles.feedbackErr : styles.feedbackOk,
                ]}
              >
                <AlertCircle
                  size={16}
                  color={feedback.type === 'error' ? '#fca5a5' : '#6ee7b7'}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    styles.feedbackText,
                    feedback.type === 'error' ? styles.feedbackErrText : styles.feedbackOkText,
                  ]}
                  numberOfLines={2}
                >
                  {feedback.message}
                </Text>
              </View>
            )}

            {/* TAB 1: FRIENDS */}
            {activeTab === 'friends' && (
              <View>
                {friends.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <View style={styles.emptyIconCircle}>
                      <UserX size={28} color="#64748b" />
                    </View>
                    <Text style={styles.emptyTitle}>No friends yet</Text>
                    <Text style={styles.emptySubtitle}>
                      Connect with friends to see their live location on your map.
                    </Text>
                    <TouchableOpacity
                      style={styles.emptyAddBtn}
                      onPress={() => setActiveTab('add')}
                      activeOpacity={0.8}
                    >
                      <UserPlus size={16} color="#ffffff" style={{ marginRight: 6 }} />
                      <Text style={styles.emptyAddBtnText}>Find & Add Friends</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  friends.map((f) => (
                    <TouchableOpacity
                      key={f.friendshipId}
                      style={styles.cardRow}
                      onPress={() => {
                        if (onLocateFriend && f.isSharingWithYou) {
                          onLocateFriend(f.user.id);
                        }
                      }}
                      activeOpacity={onLocateFriend && f.isSharingWithYou ? 0.7 : 1}
                    >
                      <UserAvatar avatarUrl={f.user.avatarUrl} username={f.user.username} />
                      <View style={styles.cardMeta}>
                        <Text style={styles.cardName} numberOfLines={1} ellipsizeMode="tail">
                          {f.user.username}
                        </Text>
                        <Text style={styles.cardSub} numberOfLines={1} ellipsizeMode="tail">
                          {f.isSharingWithYou ? 'Tap to view on map' : f.user.email}
                        </Text>
                      </View>
                      <FriendModeBadge
                        mode={f.sharingMode}
                        isSharingWithYou={f.isSharingWithYou}
                      />
                      <TouchableOpacity
                        style={styles.deleteBtn}
                        onPress={(e) => {
                          e.stopPropagation();
                          handleRemove(f.user.id, f.user.username);
                        }}
                        disabled={processingId === f.user.id}
                        activeOpacity={0.7}
                      >
                        {processingId === f.user.id ? (
                          <ActivityIndicator size="small" color="#fca5a5" />
                        ) : (
                          <Trash2 size={16} color="#fca5a5" />
                        )}
                      </TouchableOpacity>
                    </TouchableOpacity>
                  ))
                )}
              </View>
            )}

            {/* TAB 2: REQUESTS */}
            {activeTab === 'requests' && (
              <View>
                <Text style={styles.sectionHeader}>Incoming Requests</Text>
                {incomingRequests.length === 0 ? (
                  <View style={styles.requestsEmptyBox}>
                    <Inbox size={22} color="#64748b" />
                    <Text style={styles.noneText}>No pending incoming requests</Text>
                  </View>
                ) : (
                  incomingRequests.map((req) => (
                    <View key={req.id} style={styles.cardRow}>
                      <UserAvatar
                        avatarUrl={req.requester?.avatarUrl}
                        username={req.requester?.username || 'User'}
                      />
                      <View style={styles.cardMeta}>
                        <Text style={styles.cardName} numberOfLines={1} ellipsizeMode="tail">
                          {req.requester?.username}
                        </Text>
                        <Text style={styles.cardSub} numberOfLines={1} ellipsizeMode="tail">
                          {req.requester?.email}
                        </Text>
                      </View>
                      <View style={styles.reqActionBtns}>
                        <TouchableOpacity
                          style={styles.acceptBtn}
                          onPress={() => handleAccept(req.id)}
                          disabled={processingId === req.id}
                          activeOpacity={0.8}
                        >
                          {processingId === req.id ? (
                            <ActivityIndicator size="small" color="#fff" />
                          ) : (
                            <Check size={16} color="#fff" />
                          )}
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.rejectBtn}
                          onPress={() => handleReject(req.id)}
                          disabled={processingId === req.id}
                          activeOpacity={0.8}
                        >
                          <X size={16} color="#fca5a5" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                )}

                <Text style={[styles.sectionHeader, { marginTop: 18 }]}>Sent Requests</Text>
                {outgoingRequests.length === 0 ? (
                  <View style={styles.requestsEmptyBox}>
                    <Clock size={22} color="#64748b" />
                    <Text style={styles.noneText}>No outgoing requests sent</Text>
                  </View>
                ) : (
                  outgoingRequests.map((req) => (
                    <View key={req.id} style={styles.cardRow}>
                      <UserAvatar
                        avatarUrl={req.addressee?.avatarUrl}
                        username={req.addressee?.username || 'User'}
                      />
                      <View style={styles.cardMeta}>
                        <Text style={styles.cardName} numberOfLines={1} ellipsizeMode="tail">
                          {req.addressee?.username}
                        </Text>
                        <Text style={styles.cardSub} numberOfLines={1} ellipsizeMode="tail">
                          Waiting for approval...
                        </Text>
                      </View>
                      <View style={styles.pendingBadge}>
                        <Clock size={12} color="#f59e0b" />
                        <Text style={styles.pendingBadgeText}>Pending</Text>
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
                  <View style={styles.searchIconBox}>
                    <Search size={18} color="#94a3b8" />
                  </View>
                  <TextInput
                    style={styles.input}
                    placeholder="Search username or email..."
                    placeholderTextColor="#64748b"
                    value={identifier}
                    onChangeText={setIdentifier}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="send"
                    onSubmitEditing={() => handleSend()}
                    editable={!isSending}
                  />
                  {identifier.length > 0 && (
                    <TouchableOpacity
                      style={styles.clearBtn}
                      onPress={() => setIdentifier('')}
                      disabled={isSending}
                    >
                      <X size={16} color="#94a3b8" />
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[
                      styles.sendBtn,
                      (!identifier.trim() || isSending) && styles.sendBtnDisabled,
                    ]}
                    onPress={() => handleSend()}
                    disabled={!identifier.trim() || isSending}
                    activeOpacity={0.8}
                  >
                    {isSending && !sendingUserId ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <UserPlus size={18} color="#fff" />
                    )}
                  </TouchableOpacity>
                </View>

                <Text style={[styles.sectionHeader, { marginTop: 14 }]}>
                  {identifier.trim()
                    ? `Search Results (${filteredDirectory.length})`
                    : `Quick Directory (${allUsers.length})`}
                </Text>

                {filteredDirectory.length === 0 ? (
                  <View style={styles.noResultsBox}>
                    <Text style={styles.noResultsTitle}>No user found matching "{identifier}"</Text>
                    <Text style={styles.noResultsSub}>
                      You can still send a direct invite to this exact username or email:
                    </Text>
                    <TouchableOpacity
                      style={[styles.inviteDirectBtn, isSending && { opacity: 0.6 }]}
                      onPress={() => handleSend()}
                      disabled={isSending}
                      activeOpacity={0.8}
                    >
                      {isSending ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <>
                          <UserPlus size={16} color="#fff" />
                          <Text style={styles.inviteDirectText}>
                            Send request to "{identifier.trim()}"
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                ) : (
                  filteredDirectory.map((u) => {
                    const isFriend = friends.some((f) => f.user.id === u.id);
                    const isPendingOutgoing = outgoingRequests.some(
                      (r) => r.addresseeId === u.id || r.addressee?.id === u.id,
                    );
                    const incomingReq = incomingRequests.find(
                      (r) => r.requesterId === u.id || r.requester?.id === u.id,
                    );

                    return (
                      <View key={u.id} style={styles.cardRow}>
                        <UserAvatar avatarUrl={u.avatarUrl} username={u.username} />
                        <View style={styles.cardMeta}>
                          <Text style={styles.cardName} numberOfLines={1} ellipsizeMode="tail">
                            {u.username}
                          </Text>
                          <Text style={styles.cardSub} numberOfLines={1} ellipsizeMode="tail">
                            {u.email}
                          </Text>
                        </View>

                        {isFriend ? (
                          <View style={styles.friendBadge}>
                            <Check size={12} color="#10b981" />
                            <Text style={styles.friendBadgeText}>Friends</Text>
                          </View>
                        ) : isPendingOutgoing ? (
                          <View style={styles.pendingBadge}>
                            <Clock size={12} color="#f59e0b" />
                            <Text style={styles.pendingBadgeText}>Pending</Text>
                          </View>
                        ) : incomingReq ? (
                          <TouchableOpacity
                            style={styles.acceptDirectBtn}
                            onPress={() => handleAccept(incomingReq.id)}
                            disabled={processingId === incomingReq.id}
                            activeOpacity={0.8}
                          >
                            {processingId === incomingReq.id ? (
                              <ActivityIndicator size="small" color="#fff" />
                            ) : (
                              <>
                                <Check size={14} color="#fff" />
                                <Text style={styles.acceptDirectText}>Accept</Text>
                              </>
                            )}
                          </TouchableOpacity>
                        ) : (
                          <TouchableOpacity
                            style={[
                              styles.addDirectBtn,
                              isSending && sendingUserId === u.id && { opacity: 0.7 },
                            ]}
                            onPress={() => {
                              setSendingUserId(u.id);
                              handleSend(u.username);
                            }}
                            disabled={isSending}
                            activeOpacity={0.8}
                          >
                            {isSending && sendingUserId === u.id ? (
                              <ActivityIndicator size="small" color="#fff" />
                            ) : (
                              <>
                                <UserPlus size={14} color="#fff" />
                                <Text style={styles.addDirectText}>+ Add</Text>
                              </>
                            )}
                          </TouchableOpacity>
                        )}
                      </View>
                    );
                  })
                )}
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
    backgroundColor: 'rgba(4, 6, 12, 0.75)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 20,
    maxHeight: '85%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  sheetFixed: {
    height: '82%',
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
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
    gap: 8,
  },
  errorBannerText: {
    color: '#fca5a5',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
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
  bodyFixed: {
    flex: 1,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  emptySubtitle: {
    color: '#64748b',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
    marginBottom: 18,
  },
  emptyAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#6366f1',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    shadowColor: '#6366f1',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  emptyAddBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  requestsEmptyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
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
    backgroundColor: '#1e293b',
    borderWidth: 1.5,
    borderColor: '#6366f1',
  },
  avatarFallback: {
    backgroundColor: '#312e81',
    borderWidth: 1.5,
    borderColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFallbackText: {
    color: '#c7d2fe',
    fontWeight: '800',
  },
  cardMeta: {
    flex: 1,
    marginLeft: 10,
    marginRight: 6,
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
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    marginRight: 8,
  },
  modeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  badgeGhost: {
    backgroundColor: 'rgba(148, 163, 184, 0.1)',
    borderColor: 'rgba(148, 163, 184, 0.25)',
  },
  textGhost: {
    color: '#cbd5e1',
  },
  badgeEveryone: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.28)',
  },
  textEveryone: {
    color: '#6ee7b7',
  },
  badgeSelected: {
    backgroundColor: 'rgba(99, 102, 241, 0.12)',
    borderColor: 'rgba(99, 102, 241, 0.28)',
  },
  textSelected: {
    color: '#a5b4fc',
  },
  badgeExcept: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderColor: 'rgba(245, 158, 11, 0.28)',
  },
  textExcept: {
    color: '#fcd34d',
  },
  badgeMuted: {
    backgroundColor: 'rgba(100, 116, 139, 0.12)',
    borderColor: 'rgba(100, 116, 139, 0.25)',
  },
  textMuted: {
    color: '#94a3b8',
  },
  textDanger: {
    color: '#fca5a5',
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
  },
  reqActionBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  acceptBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10b981',
    borderRadius: 10,
  },
  rejectBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderRadius: 10,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    marginBottom: 10,
    paddingRight: 4,
  },
  searchIconBox: {
    paddingLeft: 12,
    paddingRight: 4,
  },
  input: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    color: '#fff',
    fontSize: 14,
  },
  clearBtn: {
    padding: 6,
  },
  sendBtn: {
    backgroundColor: '#6366f1',
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.5,
  },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  feedbackOk: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  feedbackErr: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  feedbackOkText: {
    color: '#6ee7b7',
  },
  feedbackErrText: {
    color: '#fca5a5',
  },
  friendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  friendBadgeText: {
    color: '#10b981',
    fontSize: 12,
    fontWeight: '700',
  },
  pendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  pendingBadgeText: {
    color: '#f59e0b',
    fontSize: 12,
    fontWeight: '700',
  },
  addDirectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#6366f1',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  addDirectText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  acceptDirectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#10b981',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  acceptDirectText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  noResultsBox: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  noResultsTitle: {
    color: '#f8fafc',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  noResultsSub: {
    color: '#64748b',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 12,
  },
  inviteDirectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#6366f1',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  inviteDirectText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
});
