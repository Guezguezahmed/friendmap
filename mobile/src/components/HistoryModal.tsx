import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useLocation } from '../context/LocationContext';
import { X, Clock, MapPin, Trash2, Navigation } from 'lucide-react-native';

interface HistoryModalProps {
  visible: boolean;
  onClose: () => void;
  onFocusTrail?: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  visible,
  onClose,
  onFocusTrail,
}) => {
  const { myHistory, isLoadingHistory, fetchHistory, clearHistoryTrail } = useLocation();

  useEffect(() => {
    if (visible) {
      fetchHistory(24);
    }
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Clock size={20} color="#818cf8" />
              <Text style={styles.title}>My 24-Hour Location History</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <X size={20} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          <Text style={styles.subtitle}>
            Only you can see your historical GPS route. Older points purge after 24h.
          </Text>

          {isLoadingHistory ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color="#6366f1" />
            </View>
          ) : myHistory.length === 0 ? (
            <View style={styles.emptyBox}>
              <MapPin size={36} color="#64748b" />
              <Text style={styles.emptyTitle}>No history points found</Text>
              <Text style={styles.emptySub}>Enable the GPS Transmitter to record your path.</Text>
            </View>
          ) : (
            <ScrollView style={styles.scrollList} showsVerticalScrollIndicator={false}>
              <View style={styles.metaRow}>
                <Text style={styles.countText}>{myHistory.length} positions recorded</Text>
                <View style={styles.metaActions}>
                  {onFocusTrail && (
                    <TouchableOpacity
                      style={styles.focusBtn}
                      onPress={() => {
                        onFocusTrail();
                        onClose();
                      }}
                    >
                      <Navigation size={13} color="#38bdf8" />
                      <Text style={styles.focusBtnText}>Focus Map</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={styles.clearBtn} onPress={clearHistoryTrail}>
                    <Trash2 size={13} color="#fca5a5" />
                    <Text style={styles.clearBtnText}>Hide Trail</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {myHistory.map((pt, idx) => (
                <View key={pt.id || idx} style={styles.timelineRow}>
                  <View style={styles.dot} />
                  <View style={styles.timelineContent}>
                    <Text style={styles.timeText}>
                      {new Date(pt.timestamp).toLocaleTimeString()} — {new Date(pt.timestamp).toLocaleDateString()}
                    </Text>
                    <Text style={styles.coordsText}>
                      {pt.latitude.toFixed(5)}, {pt.longitude.toFixed(5)} (±{Math.round(pt.accuracy)}m)
                    </Text>
                  </View>
                </View>
              ))}
            </ScrollView>
          )}

          <TouchableOpacity style={styles.doneBtn} onPress={onClose}>
            <Text style={styles.doneBtnText}>Close</Text>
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
    maxHeight: '80%',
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
    fontSize: 17,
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
  loadingBox: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  emptyTitle: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  emptySub: {
    color: '#64748b',
    fontSize: 12,
  },
  scrollList: {
    maxHeight: 320,
    marginBottom: 14,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  countText: {
    color: '#818cf8',
    fontSize: 12,
    fontWeight: '600',
  },
  metaActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  focusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.25)',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  focusBtnText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '700',
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  clearBtnText: {
    color: '#fca5a5',
    fontSize: 11,
    fontWeight: '600',
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
    paddingLeft: 4,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#6366f1',
    marginTop: 5,
    marginRight: 10,
  },
  timelineContent: {
    flex: 1,
  },
  timeText: {
    color: '#94a3b8',
    fontSize: 11,
  },
  coordsText: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  doneBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  doneBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
