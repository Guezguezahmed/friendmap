const io = require('socket.io-client');
const http = require('http');
const fs = require('fs');
const path = require('path');

async function login(identifier) {
  const res = await fetch('http://localhost:8000/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password: 'password123' }),
  });
  const data = await res.json();
  return data.accessToken;
}

function fetchGauge() {
  return new Promise((resolve, reject) => {
    http.get('http://localhost:3001/metrics', (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        const match = data.match(/active_websocket_connections\s+(\d+)/);
        resolve(match ? match[0] : 'not found');
      });
    }).on('error', reject);
  });
}

async function fetchHealth() {
  const res = await fetch('http://localhost:3001/health');
  const data = await res.json();
  return data.info?.websockets || data.details?.websockets;
}

async function run() {
  console.log('Logging in Alice and Bob...');
  const tokenAlice = await login('alice@example.com');
  const tokenBob = await login('bob@example.com');

  console.log('--- Initial Gauge & Health Reading ---');
  console.log('Metrics Prometheus:', await fetchGauge());
  console.log('/health websockets:', JSON.stringify(await fetchHealth()));

  console.log('\nConnecting 2 WebSocket clients...');
  const socket1 = io('http://localhost:3001', {
    auth: { token: tokenAlice },
    transports: ['websocket'],
  });

  const socket2 = io('http://localhost:3001', {
    auth: { token: tokenBob },
    transports: ['websocket'],
  });

  await new Promise((resolve) => {
    let connected = 0;
    const check = () => {
      connected++;
      if (connected === 2) resolve();
    };
    socket1.on('connect', check);
    socket2.on('connect', check);
  });

  // Short delay for server to register connection
  await new Promise((r) => setTimeout(r, 400));

  console.log('\n--- Reading With 2 Connected Clients ---');
  console.log('Metrics Prometheus:', await fetchGauge());
  console.log('/health websockets:', JSON.stringify(await fetchHealth()));

  console.log('\nDisconnecting both clients...');
  socket1.disconnect();
  socket2.disconnect();

  // Short delay for server to register disconnect
  await new Promise((r) => setTimeout(r, 500));

  console.log('\n--- Reading After Disconnecting Both Clients ---');
  console.log('Metrics Prometheus:', await fetchGauge());
  console.log('/health websockets:', JSON.stringify(await fetchHealth()));
}

run().catch(console.error);
