import ws from 'k6/ws';
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Counter } from 'k6/metrics';

const broadcastLatency = new Trend('broadcast_delivery_latency_ms');
const receivedBroadcasts = new Counter('received_broadcasts_total');

export const options = {
  scenarios: {
    concurrent_viewers: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '5s', target: 50 },
        { duration: '15s', target: 150 },
        { duration: '5s', target: 0 },
      ],
    },
  },
  thresholds: {
    ws_connecting: ['p(95)<500'],
  },
};

const BASE_HTTP = __ENV.BASE_URL || 'http://localhost:3001';
const BASE_WS = __ENV.WS_URL || 'ws://localhost:3001';

export function setup() {
  const bobRes = http.post(
    `${BASE_HTTP}/auth/login`,
    JSON.stringify({ identifier: 'bob', password: 'password123' }),
    { headers: { 'Content-Type': 'application/json' } },
  );

  return {
    viewerToken: JSON.parse(bobRes.body).accessToken,
  };
}

export default function (data) {
  const token = __ENV.TEST_JWT || data.viewerToken;
  const url = `${BASE_WS}/socket.io/?EIO=4&transport=websocket&token=${encodeURIComponent(token)}`;

  const res = ws.connect(url, {}, function (socket) {
    socket.on('open', () => {
      socket.send('40'); // Socket.IO connect
    });

    socket.on('message', (msg) => {
      if (typeof msg === 'string' && msg.startsWith('42')) {
        try {
          const parsed = JSON.parse(msg.substring(2));
          if (parsed[0] === 'friend:location_update' && parsed[1]) {
            receivedBroadcasts.add(1);
            if (parsed[1].serverSentAt) {
              const latency = Date.now() - parsed[1].serverSentAt;
              if (latency >= 0) {
                broadcastLatency.add(latency);
              }
            }
          }
        } catch {}
      } else if (msg === '2') {
        socket.send('3'); // ping/pong
      }
    });

    socket.setTimeout(() => {
      socket.close();
    }, 12000);
  });

  check(res, { 'connected successfully': (r) => r && r.status === 101 });
  sleep(1);
}
