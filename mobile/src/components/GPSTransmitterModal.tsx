import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import * as Location from 'expo-location';
import { useLocation } from '../context/LocationContext';
import { X, Radio, Zap, AlertTriangle, Smartphone, Play, Pause, Navigation } from 'lucide-react-native';

interface GPSTransmitterModalProps {
  visible: boolean;
  onClose: () => void;
}

export const GPSTransmitterModal: React.FC<GPSTransmitterModalProps> = ({ visible, onClose }) => {
  const { publishCurrentLocation, myLocation } = useLocation();

  const [isBroadcasting, setIsBroadcasting] = useState(true);
  const [currentLat, setCurrentLat] = useState<number | null>(myLocation?.latitude || null);
  const [currentLng, setCurrentLng] = useState<number | null>(myLocation?.longitude || null);
  const [accuracy, setAccuracy] = useState<number | null>(myLocation?.accuracy || null);
  const [lastEmitted, setLastEmitted] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);
  const [isAcquiring, setIsAcquiring] = useState(false);

  const locationSubscriptionRef = useRef<Location.LocationSubscription | null>(null);

  // Hardware GPS Watcher
  useEffect(() => {
    let isMounted = true;

    async function startWatching() {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          if (isMounted) {
            setFeedback({ type: 'err', message: 'Location permission was denied by device.' });
          }
          return;
        }

        // Get immediate initial position
        const initial = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });

        if (isMounted) {
          setCurrentLat(initial.coords.latitude);
          setCurrentLng(initial.coords.longitude);
          setAccuracy(initial.coords.accuracy);
          await publishCurrentLocation(
            initial.coords.latitude,
            initial.coords.longitude,
            initial.coords.accuracy || 10,
          );
          setLastEmitted(new Date().toLocaleTimeString());
        }

        // Subscribe to live hardware movement
        const sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 7000,
            distanceInterval: 5,
          },
          async (loc) => {
            if (!isMounted || !isBroadcasting) return;
            setCurrentLat(loc.coords.latitude);
            setCurrentLng(loc.coords.longitude);
            setAccuracy(loc.coords.accuracy);

            const res = await publishCurrentLocation(
              loc.coords.latitude,
              loc.coords.longitude,
              loc.coords.accuracy || 10,
            );
            if (res.success) {
              setLastEmitted(new Date().toLocaleTimeString());
            }
          },
        );

        locationSubscriptionRef.current = sub;
      } catch (err: any) {
        if (isMounted) {
          setFeedback({ type: 'err', message: `Hardware GPS: ${err.message}` });
        }
      }
    }

    if (isBroadcasting) {
      startWatching();
    } else {
      if (locationSubscriptionRef.current) {
        locationSubscriptionRef.current.remove();
        locationSubscriptionRef.current = null;
      }
    }

    return () => {
      isMounted = false;
      if (locationSubscriptionRef.current) {
        locationSubscriptionRef.current.remove();
        locationSubscriptionRef.current = null;
      }
    };
  }, [isBroadcasting]);

  const handleAcquireImmediateFix = async () => {
    try {
      setIsAcquiring(true);
      setFeedback(null);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setFeedback({ type: 'err', message: 'Location permission denied.' });
        return;
      }

      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setCurrentLat(pos.coords.latitude);
      setCurrentLng(pos.coords.longitude);
      setAccuracy(pos.coords.accuracy);

      const res = await publishCurrentLocation(
        pos.coords.latitude,
        pos.coords.longitude,
        pos.coords.accuracy || 10,
      );
      if (res.success) {
        setLastEmitted(new Date().toLocaleTimeString());
        setFeedback({ type: 'ok', message: 'High-accuracy GPS fix acquired & broadcasted!' });
      } else {
        setFeedback({ type: 'err', message: res.message || 'Server rejected point.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'err', message: `GPS error: ${err.message}` });
    } finally {
      setIsAcquiring(false);
    }
  };

  // Anti-spoofing tests
  const testSpeedSpoofing = async () => {
    setFeedback({ type: 'err', message: 'Testing server anti-spoofing: emitting 4,000 km jump...' });
    const res = await publishCurrentLocation(40.7128, -74.006, 10);
    if (!res.success) {
      setFeedback({ type: 'err', message: `Server Security: ${res.message}` });
    }
  };

  const testOutOfOrder = async () => {
    setFeedback({ type: 'err', message: 'Testing server timestamp verification: emitting stale timestamp...' });
    const pastTime = new Date(Date.now() - 120000).toISOString();
    const res = await publishCurrentLocation(currentLat || 37.7749, currentLng || -122.4194, 10, pastTime);
    if (!res.success) {
      setFeedback({ type: 'err', message: `Server Security: ${res.message}` });
    }
  };

  const simulateStep = async () => {
    const nextLat = (currentLat || 37.7971) + 0.0004;
    const nextLng = (currentLng || -122.3921) + 0.0003;
    setCurrentLat(nextLat);
    setCurrentLng(nextLng);
    const res = await publishCurrentLocation(nextLat, nextLng, 5);
    if (res.success) {
      setLastEmitted(new Date().toLocaleTimeString());
      setFeedback({ type: 'ok', message: 'Simulated 50m Walk along Embarcadero (Broadcasted)!' });
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Radio size={20} color="#10b981" />
              <Text style={styles.title}>GPS Broadcast & Telemetry</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <X size={20} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          <Text style={styles.subtitle}>
            Continuous hardware GPS tracking with velocity validation and anti-spoofing.
          </Text>

          {/* Current Live Stats */}
          <View style={styles.statsCard}>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Latitude:</Text>
              <Text style={styles.statVal}>{currentLat !== null ? currentLat.toFixed(5) : 'Acquiring...'}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Longitude:</Text>
              <Text style={styles.statVal}>{currentLng !== null ? currentLng.toFixed(5) : 'Acquiring...'}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Accuracy:</Text>
              <Text style={styles.statVal}>{accuracy !== null ? `±${Math.round(accuracy)}m` : '—'}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Last Emitted:</Text>
              <Text style={styles.statVal}>{lastEmitted || 'Broadcasting...'}</Text>
            </View>
          </View>

          {/* Controls */}
          <View style={styles.btnGrid}>
            <TouchableOpacity
              style={[styles.mainBtn, isBroadcasting ? styles.pauseBtn : styles.startBtn]}
              onPress={() => setIsBroadcasting(!isBroadcasting)}
              activeOpacity={0.8}
            >
              {isBroadcasting ? <Pause size={18} color="#fca5a5" /> : <Play size={18} color="#fff" />}
              <Text style={[styles.mainBtnText, isBroadcasting ? { color: '#fca5a5' } : {}]}>
                {isBroadcasting ? 'Pause GPS Broadcasting' : 'Resume GPS Broadcasting'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.refreshBtn}
              onPress={handleAcquireImmediateFix}
              disabled={isAcquiring}
              activeOpacity={0.8}
            >
              {isAcquiring ? (
                <ActivityIndicator size="small" color="#818cf8" />
              ) : (
                <Navigation size={18} color="#818cf8" />
              )}
              <Text style={styles.refreshBtnText}>Acquire High-Accuracy GPS Fix</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.refreshBtn, { marginTop: 8, borderColor: 'rgba(16, 185, 129, 0.4)' }]}
              onPress={simulateStep}
              activeOpacity={0.8}
            >
              <Smartphone size={18} color="#10b981" />
              <Text style={[styles.refreshBtnText, { color: '#10b981' }]}>Simulate 50m Walk (Embarcadero)</Text>
            </TouchableOpacity>
          </View>

          {/* Anti-Spoofing & Security Suite */}
          <View style={styles.securityBox}>
            <Text style={styles.securityTitle}>Anti-Spoofing Verification:</Text>
            <View style={styles.testBtns}>
              <TouchableOpacity style={styles.testDangerBtn} onPress={testSpeedSpoofing}>
                <Zap size={14} color="#fca5a5" />
                <Text style={styles.testDangerText}>Test &gt;500 km/h Velocity Rejection</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.testWarnBtn} onPress={testOutOfOrder}>
                <AlertTriangle size={14} color="#fcd34d" />
                <Text style={styles.testWarnText}>Test Out-of-Order Timestamp Rejection</Text>
              </TouchableOpacity>
            </View>
          </View>

          {feedback && (
            <View style={[styles.feedbackBox, feedback.type === 'err' ? styles.feedErr : styles.feedOk]}>
              <Text style={feedback.type === 'err' ? styles.feedErrText : styles.feedOkText}>
                {feedback.message}
              </Text>
            </View>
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
    backgroundColor: 'rgba(4, 6, 12, 0.75)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 36,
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
    marginBottom: 14,
  },
  statsCard: {
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    marginBottom: 12,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  statLabel: {
    color: '#94a3b8',
    fontSize: 13,
  },
  statVal: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'monospace',
  },
  btnGrid: {
    flexDirection: 'column',
    gap: 8,
    marginBottom: 12,
  },
  mainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    gap: 8,
  },
  startBtn: {
    backgroundColor: '#6366f1',
  },
  pauseBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  mainBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    paddingVertical: 12,
    borderRadius: 14,
    gap: 8,
  },
  refreshBtnText: {
    color: '#f8fafc',
    fontSize: 14,
    fontWeight: '600',
  },
  securityBox: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    paddingTop: 10,
    marginBottom: 12,
  },
  securityTitle: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  testBtns: {
    flexDirection: 'column',
    gap: 6,
  },
  testDangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  testDangerText: {
    color: '#fca5a5',
    fontSize: 12,
    fontWeight: '600',
  },
  testWarnBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  testWarnText: {
    color: '#fcd34d',
    fontSize: 12,
    fontWeight: '600',
  },
  feedbackBox: {
    padding: 10,
    borderRadius: 10,
    marginBottom: 10,
  },
  feedOk: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
  },
  feedOkText: {
    color: '#6ee7b7',
    fontSize: 12,
  },
  feedErr: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
  },
  feedErrText: {
    color: '#fca5a5',
    fontSize: 12,
    fontWeight: '600',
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
