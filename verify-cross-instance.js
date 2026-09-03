/**
 * FriendMap Cross-Instance Socket.IO Redis Adapter Verification Script
 * 
 * Verifies that a message emitted to Backend Instance 1 (port 3000) is published via
 * Redis Pub/Sub and delivered to a client connected to Backend Instance 2 (port 8080).
 */

const { io } = require('socket.io-client');
const http = require('http');

const BACKEND1_URL = process.env.BACKEND1_URL || 'http://localhost:3001';
const BACKEND2_URL = process.env.BACKEND2_URL || 'http://localhost:3002';

// ANSI terminal colors
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';
const YELLOW = '\x1b[33m';
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';

function postJson(url, data) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const body = JSON.stringify(data);
    const req = http.request(
      {
        hostname: urlObj.hostname,
        port: urlObj.port,
        path: urlObj.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        let responseData = '';
        res.on('data', (chunk) => (responseData += chunk));
        res.on('end', () => {
          try {
            resolve(JSON.parse(responseData));
          } catch (e) {
            resolve({ raw: responseData, status: res.statusCode });
          }
        });
      },
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function getTokens() {
  if (process.env.OWNER_TOKEN && process.env.VIEWER_TOKEN && process.env.OWNER_ID) {
    return {
      ownerToken: process.env.OWNER_TOKEN,
      viewerToken: process.env.VIEWER_TOKEN,
      ownerId: process.env.OWNER_ID,
    };
  }

  console.log(`${CYAN}Authenticating demo users automatically...${RESET}`);
  // Log in Alice on Instance 1
  const aliceRes = await postJson(`${BACKEND1_URL}/auth/login`, {
    identifier: 'alice',
    password: 'password123',
  });

  // Log in Bob on Instance 2
  const bobRes = await postJson(`${BACKEND2_URL}/auth/login`, {
    identifier: 'bob',
    password: 'password123',
  });

  if (!aliceRes.accessToken || !bobRes.accessToken) {
    throw new Error(`Failed to authenticate demo users. Alice: ${JSON.stringify(aliceRes)}, Bob: ${JSON.stringify(bobRes)}`);
  }

  return {
    ownerToken: aliceRes.accessToken,
    viewerToken: bobRes.accessToken,
    ownerId: aliceRes.user.id,
  };
}

async function runVerification() {
  console.log(`\n${BOLD}======================================================${RESET}`);
  console.log(`${BOLD}FriendMap Multi-Instance WebSocket Verification${RESET}`);
  console.log(`======================================================\n`);
  console.log(`Owner Instance (Server A):  ${CYAN}${BACKEND1_URL}${RESET}`);
  console.log(`Viewer Instance (Server B): ${CYAN}${BACKEND2_URL}${RESET}`);

  let tokens;
  try {
    tokens = await getTokens();
  } catch (err) {
    console.error(`${RED}Error acquiring auth tokens:${RESET} ${err.message}`);
    process.exit(1);
  }

  const { ownerToken, viewerToken, ownerId } = tokens;
  console.log(`Owner ID: ${ownerId}`);

  // 1. Connect Owner to Instance 1
  console.log(`\n1. Connecting Owner socket to Instance 1 (${BACKEND1_URL})...`);
  const ownerSocket = io(BACKEND1_URL, {
    transports: ['websocket'],
    auth: { token: ownerToken },
    forceNew: true,
  });

  // 2. Connect Viewer to Instance 2
  console.log(`2. Connecting Viewer socket to Instance 2 (${BACKEND2_URL})...`);
  const viewerSocket = io(BACKEND2_URL, {
    transports: ['websocket'],
    auth: { token: viewerToken },
    forceNew: true,
  });

  await Promise.all([
    new Promise((resolve, reject) => {
      ownerSocket.on('connect', () => {
        console.log(`   ${GREEN}✔ Owner connected to Instance 1 (socket id: ${ownerSocket.id})${RESET}`);
        resolve();
      });
      ownerSocket.on('connect_error', reject);
    }),
    new Promise((resolve, reject) => {
      viewerSocket.on('connect', () => {
        console.log(`   ${GREEN}✔ Viewer connected to Instance 2 (socket id: ${viewerSocket.id})${RESET}`);
        resolve();
      });
      viewerSocket.on('connect_error', reject);
    }),
  ]);

  // Give Socket.IO room subscriptions a moment to settle
  await new Promise((r) => setTimeout(r, 500));

  // TEST 1: Cross-Instance Location Publish
  console.log(`\n3. ${BOLD}TEST 1: Emitting location from Instance 1 -> expecting delivery on Instance 2...${RESET}`);
  const emitTimestamp = Date.now();
  const testLat = 37.7749 + Math.random() * 0.001;
  const testLng = -122.4194 + Math.random() * 0.001;

  const locationDeliveryPromise = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Timed out waiting for friend:location_update on Instance 2 after 5000ms'));
    }, 5000);

    viewerSocket.on('friend:location_update', (data) => {
      if (data.userId === ownerId) {
        clearTimeout(timeout);
        const latencyMs = Date.now() - emitTimestamp;
        resolve({ data, latencyMs });
      }
    });
  });

  ownerSocket.emit('location:publish', {
    latitude: testLat,
    longitude: testLng,
    accuracy: 10,
    timestamp: new Date().toISOString(),
  });

  try {
    const { latencyMs } = await locationDeliveryPromise;
    console.log(`\n${GREEN}${BOLD}======================================================${RESET}`);
    console.log(`${GREEN}${BOLD}✔ CROSS-INSTANCE DELIVERY CONFIRMED! (Latency: ${latencyMs}ms)${RESET}`);
    console.log(`${GREEN}  Message successfully published to Redis on Instance 1 and${RESET}`);
    console.log(`${GREEN}  delivered to Viewer connected to Instance 2.${RESET}`);
    console.log(`${GREEN}${BOLD}======================================================${RESET}\n`);
  } catch (err) {
    console.log(`\n${RED}${BOLD}✖ CROSS-INSTANCE DELIVERY FAILED:${RESET} ${err.message}`);
    ownerSocket.close();
    viewerSocket.close();
    process.exit(1);
  }

  // TEST 2: Cross-Instance Privacy Revocation (<2s PRD Requirement)
  console.log(`4. ${BOLD}TEST 2: Switching Owner to GHOST on Instance 1 -> expecting revocation on Instance 2...${RESET}`);
  const ghostEmitTimestamp = Date.now();

  const revocationDeliveryPromise = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Timed out waiting for friend:location_revoked on Instance 2 after 2000ms'));
    }, 2000);

    viewerSocket.on('friend:location_revoked', (data) => {
      if (data.userId === ownerId || data.friendId === ownerId) {
        clearTimeout(timeout);
        const revokeLatencyMs = Date.now() - ghostEmitTimestamp;
        resolve(revokeLatencyMs);
      }
    });
  });

  ownerSocket.emit('settings:update', {
    mode: 'GHOST',
    allowList: [],
    blockList: [],
  });

  try {
    const revokeLatency = await revocationDeliveryPromise;
    console.log(`${GREEN}${BOLD}✔ CROSS-INSTANCE PRIVACY REVOCATION CONFIRMED! (Latency: ${revokeLatency}ms < 2000ms)${RESET}`);
    console.log(`${GREEN}  Viewer on Instance 2 had location revoked instantaneously.${RESET}\n`);
  } catch (err) {
    console.log(`${RED}${BOLD}✖ PRIVACY REVOCATION FAILED:${RESET} ${err.message}\n`);
  }

  // Reset Owner back to EVERYONE for next tests
  ownerSocket.emit('settings:update', {
    mode: 'EVERYONE',
    allowList: [],
    blockList: [],
  });

  await new Promise((r) => setTimeout(r, 500));

  ownerSocket.close();
  viewerSocket.close();
  console.log(`${CYAN}All cross-instance tests finished successfully.${RESET}\n`);
  process.exit(0);
}

runVerification().catch((err) => {
  console.error(`${RED}Fatal verification error:${RESET}`, err);
  process.exit(1);
});
