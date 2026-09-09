import React, { useRef, useEffect, forwardRef, useImperativeHandle } from 'react';
import { View, StyleSheet, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { Navigation } from 'lucide-react-native';
import { LocationData, HistoryPoint } from '../types';

export interface NativeMapViewRef {
  recenterOnUser: () => void;
  focusLocation: (lat: number, lng: number, zoom?: number) => void;
  fitTrailBounds: () => void;
}

interface MapViewProps {
  friendsLocations: LocationData[];
  myLocation: { latitude: number; longitude: number; accuracy: number } | null;
  historyTrail: HistoryPoint[];
  onSelectFriend: (friend: LocationData) => void;
}

const leafletHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    body, html, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #0f172a; overflow: hidden; }
    .friend-marker-box {
      display: flex; flex-direction: column; align-items: center; position: relative;
      transform: translate(-50%, -100%); cursor: pointer;
    }
    .avatar-bubble {
      width: 46px; height: 46px; border-radius: 50%; background: #1e293b;
      border: 3px solid #6366f1; box-shadow: 0 4px 14px rgba(99, 102, 241, 0.6);
      display: flex; align-items: center; justify-content: center; overflow: hidden; position: relative;
    }
    .avatar-bubble.stale { border-color: #64748b; filter: grayscale(0.8) opacity(0.7); box-shadow: none; }
    .avatar-bubble img { width: 100%; height: 100%; object-fit: cover; }
    .status-dot {
      position: absolute; bottom: -2px; right: -2px; width: 13px; height: 13px;
      border-radius: 50%; background: #10b981; border: 2.5px solid #0f172a;
    }
    .status-dot.stale { background: #f59e0b; }
    .marker-label {
      background: rgba(15, 23, 42, 0.92); border: 1px solid rgba(255, 255, 255, 0.15);
      padding: 2px 8px; border-radius: 12px; font-size: 11px; font-weight: 700;
      color: #f8fafc; margin-top: 4px; white-space: nowrap; font-family: -apple-system, sans-serif;
      box-shadow: 0 2px 6px rgba(0,0,0,0.4);
      max-width: 120px; overflow: hidden; text-overflow: ellipsis; text-align: center;
    }
    .pulse-ring {
      position: absolute; width: 46px; height: 46px; border-radius: 50%;
      border: 2px solid #6366f1; animation: pulseRing 2s infinite; pointer-events: none;
    }
    @keyframes pulseRing {
      0% { transform: scale(1); opacity: 0.9; }
      100% { transform: scale(2.2); opacity: 0; }
    }
    .my-pulse-box {
      width: 32px; height: 32px; position: relative; display: flex; align-items: center; justify-content: center;
      transform: translate(-50%, -50%);
    }
    .my-pulse-ring {
      position: absolute; width: 32px; height: 32px; border-radius: 50%;
      background: rgba(99, 102, 241, 0.35); animation: myRadar 2s infinite ease-out;
    }
    .my-dot {
      width: 14px; height: 14px; border-radius: 50%; background: #6366f1;
      border: 3px solid #ffffff; box-shadow: 0 0 10px rgba(99, 102, 241, 0.9); z-index: 2;
    }
    @keyframes myRadar {
      0% { transform: scale(0.6); opacity: 1; }
      100% { transform: scale(2.4); opacity: 0; }
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: false, attributionControl: false }).setView([35.734, 10.573], 13);
    
    // OpenStreetMap clean tiles (Zero watermarks, 100% free, no API key required)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19
    }).addTo(map);

    var friendMarkers = {};
    var myMarker = null;
    var historyLine = null;
    var hasCenteredOnUser = false;

    function postToRN(type, data) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: type, data: data }));
      }
    }

    window.recenterOnUser = function() {
      if (map && myMarker) {
        map.setView(myMarker.getLatLng(), 15, { animate: true });
      }
    };

    window.focusLocation = function(lat, lng, zoom) {
      if (map) {
        map.setView([lat, lng], zoom || 15, { animate: true });
      }
    };

    window.fitTrailBounds = function() {
      if (map && historyLine) {
        map.fitBounds(historyLine.getBounds(), { padding: [50, 50], maxZoom: 16 });
      }
    };

    window.updateLocations = function(friends, myLoc, history) {
      // 1. Update My Location Marker
      if (myLoc) {
        var myLatLng = [myLoc.latitude, myLoc.longitude];
        if (!myMarker) {
          var myIcon = L.divIcon({
            className: 'custom-my-icon',
            html: '<div class="my-pulse-box"><div class="my-pulse-ring"></div><div class="my-dot"></div></div>',
            iconSize: [32, 32], iconAnchor: [16, 16]
          });
          myMarker = L.marker(myLatLng, { icon: myIcon, zIndexOffset: 2000 }).addTo(map);
        } else {
          myMarker.setLatLng(myLatLng);
        }

        // Auto-center on user's real position on first acquisition
        if (!hasCenteredOnUser) {
          map.setView(myLatLng, 15);
          hasCenteredOnUser = true;
        }
      }

      // 2. Update Friend Markers
      var activeIds = {};
      friends.forEach(function(friend) {
        activeIds[friend.userId] = true;
        var latLng = [friend.latitude, friend.longitude];
        var isStale = !!friend.isStale;
        var initial = (friend.username || 'U').charAt(0).toUpperCase();
        var avatarHtml = friend.avatarUrl 
          ? '<img src="' + friend.avatarUrl + '" onerror="this.style.display=\\'none\\'" />'
          : '<span style="font-weight:800;color:#fff;font-size:18px;">' + initial + '</span>';

        var iconHtml = '<div class="friend-marker-box">' +
          '<div class="avatar-bubble ' + (isStale ? 'stale' : '') + '">' +
          (!isStale ? '<div class="pulse-ring"></div>' : '') +
          avatarHtml +
          '</div>' +
          '<div class="status-dot ' + (isStale ? 'stale' : '') + '"></div>' +
          '<div class="marker-label">' + friend.username + ' • ' + (friend.relativeTime || 'live') + '</div>' +
          '</div>';

        var customIcon = L.divIcon({
          className: 'friend-div-icon',
          html: iconHtml,
          iconSize: [46, 64], iconAnchor: [23, 64]
        });

        if (friendMarkers[friend.userId]) {
          friendMarkers[friend.userId].setLatLng(latLng);
          friendMarkers[friend.userId].setIcon(customIcon);
        } else {
          var m = L.marker(latLng, { icon: customIcon }).addTo(map);
          m.on('click', function() {
            postToRN('FRIEND_TAP', friend);
          });
          friendMarkers[friend.userId] = m;
        }
      });

      // Remove revoked or gone-ghost friends
      for (var uid in friendMarkers) {
        if (!activeIds[uid]) {
          map.removeLayer(friendMarkers[uid]);
          delete friendMarkers[uid];
        }
      }

      // 3. Update History Polyline
      if (history && history.length > 1) {
        var pts = history.map(function(p) { return [p.latitude, p.longitude]; });
        if (historyLine) map.removeLayer(historyLine);
        historyLine = L.polyline(pts, { color: '#6366f1', weight: 4, opacity: 0.85, dashArray: '6, 6' }).addTo(map);
      } else if (historyLine) {
        map.removeLayer(historyLine);
        historyLine = null;
      }
    };
  </script>
</body>
</html>
`;

export const NativeMapView = forwardRef<NativeMapViewRef, MapViewProps>(
  ({ friendsLocations, myLocation, historyTrail, onSelectFriend }, ref) => {
    const insets = useSafeAreaInsets();
    const webViewRef = useRef<WebView>(null);

    const sendUpdates = () => {
      if (webViewRef.current) {
        const payload = JSON.stringify({
          friends: friendsLocations,
          myLoc: myLocation,
          history: historyTrail,
        });
        webViewRef.current.injectJavaScript(`
          if (window.updateLocations) {
            var data = ${payload};
            window.updateLocations(data.friends, data.myLoc, data.history);
          }
          true;
        `);
      }
    };

    // Send coordinates to map whenever state changes
    useEffect(() => {
      sendUpdates();
    }, [friendsLocations, myLocation, historyTrail]);

    const handleMessage = (event: WebViewMessageEvent) => {
      try {
        const msg = JSON.parse(event.nativeEvent.data);
        if (msg.type === 'FRIEND_TAP') {
          onSelectFriend(msg.data);
        }
      } catch (err) {
        console.warn('Map bridge message error', err);
      }
    };

    const handleRecenter = () => {
      if (webViewRef.current) {
        webViewRef.current.injectJavaScript(`
          if (window.recenterOnUser) {
            window.recenterOnUser();
          }
          true;
        `);
      }
    };

    useImperativeHandle(ref, () => ({
      recenterOnUser: handleRecenter,
      focusLocation: (lat: number, lng: number, zoom = 15) => {
        if (webViewRef.current) {
          webViewRef.current.injectJavaScript(`
            if (window.focusLocation) {
              window.focusLocation(${lat}, ${lng}, ${zoom});
            }
            true;
          `);
        }
      },
      fitTrailBounds: () => {
        if (webViewRef.current) {
          webViewRef.current.injectJavaScript(`
            if (window.fitTrailBounds) {
              window.fitTrailBounds();
            }
            true;
          `);
        }
      },
    }));

    return (
      <View style={styles.container}>
        <WebView
          ref={webViewRef}
          originWhitelist={['*']}
          source={{ html: leafletHtml }}
          style={styles.webview}
          scrollEnabled={false}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          onMessage={handleMessage}
          onLoadEnd={sendUpdates}
          startInLoadingState={true}
          renderLoading={() => (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#6366f1" />
            </View>
          )}
        />

        {/* Floating Recenter on Me Button */}
        {myLocation && (
          <TouchableOpacity
            style={[
              styles.recenterButton,
              { bottom: Math.max(insets.bottom + 8, 16) + 68 },
            ]}
            onPress={handleRecenter}
            activeOpacity={0.8}
          >
            <Navigation size={20} color="#38bdf8" />
          </TouchableOpacity>
        )}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#090d16',
  },
  webview: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  loadingContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#090d16',
  },
  recenterButton: {
    position: 'absolute',
    right: 20,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 10,
  },
});
