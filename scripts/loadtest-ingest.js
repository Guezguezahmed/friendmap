import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';

const tokens = JSON.parse(open('../load-tokens.json'));

const status2xx = new Counter('status_2xx');
const status400 = new Counter('status_400_bad_request');
const status429 = new Counter('status_429_throttled');
const status500 = new Counter('status_5xx_server_error');
const statusConnReset = new Counter('err_conn_reset');
const statusConnRefused = new Counter('err_conn_refused');
const statusTimeout = new Counter('err_timeout');
const statusOtherErr = new Counter('err_other');

export const options = {
  scenarios: {
    ramping_ingest: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 200 },
        { duration: '1m', target: 1000 },
        { duration: '1m', target: 3000 },
        { duration: '30s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<300'], // 95% of requests under 300ms
    http_req_failed: ['rate<0.01'],    // less than 1% errors
  },
};

const BASE = __ENV.BASE_URL || 'http://localhost:3001';

// Per-VU module state persisted across iterations of that VU
let currentLat = null;
let currentLng = null;
let sampleLogged = 0;

export default function () {
  // Exact 1:1 mapping: VU 1 -> user 1, VU 3000 -> user 3000
  const vuIndex = (__VU - 1) % tokens.length;
  const token = tokens[vuIndex];

  // Initialize unique starting position per VU (spread across San Francisco)
  if (currentLat === null) {
    currentLat = 37.7749 + ((vuIndex % 50) * 0.001);
    currentLng = -122.4194 + (Math.floor(vuIndex / 50) * 0.001);
  } else {
    // Realistic walking step: ~10 meters (0.00009 deg lat, 0.00007 deg lng)
    // Over a ~2s interval, speed is ~18 km/h (jogging, well below 500 km/h)
    currentLat += 0.00009;
    currentLng += 0.00007;
  }

  const payload = JSON.stringify({
    latitude: currentLat,
    longitude: currentLng,
    accuracy: 10,
    timestamp: new Date().toISOString(),
  });

  const res = http.post(`${BASE}/location/publish`, payload, {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });

  // Track status code and error breakdown
  if (res.status === 200 || res.status === 201) {
    status2xx.add(1);
  } else if (res.status === 400) {
    status400.add(1);
  } else if (res.status === 429) {
    status429.add(1);
  } else if (res.status >= 500) {
    status500.add(1);
  } else if (res.status === 0) {
    const errStr = res.error || '';
    if (errStr.includes('reset')) {
      statusConnReset.add(1);
    } else if (errStr.includes('refused') || errStr.includes('dial')) {
      statusConnRefused.add(1);
    } else if (errStr.includes('timeout')) {
      statusTimeout.add(1);
    } else {
      statusOtherErr.add(1);
    }
  } else {
    statusOtherErr.add(1);
  }

  if (res.status !== 200 && res.status !== 201 && sampleLogged < 5) {
    console.error(`Sample failure: status=${res.status} error="${res.error}" body="${res.body ? res.body.substring(0, 80) : ''}"`);
    sampleLogged++;
  }

  check(res, {
    'status is 200 or 201': (r) => r.status === 200 || r.status === 201,
  });

  // Mobile GPS emit cadence: 1.5s - 2.5s
  sleep(Math.random() * 1.0 + 1.5);
}
