const io = require('socket.io-client');
const http = require('http');
const fs = require('fs');
const path = require('path');

const tokens = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../load-tokens.json')));
const token1 = tokens[0];
const token2 = tokens[1];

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

async function run() {
  console.log('--- Initial Gauge Reading ---');
  console.log(await fetchGauge());

  console.log('\nConnecting 2 WebSocket clients...');
  const socket1 = io('http://localhost:3001', {
    auth: { token: token1 },
    transports: ['websocket'],
  });

  const socket2 = io('http://localhost:3001', {
    auth: { token: token2 },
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
  await new Promise((r) => setTimeout(r, 200));

  console.log('\n--- Gauge Reading With 2 Connected Clients ---');
  console.log(await fetchGauge());

  console.log('\nDisconnecting both clients...');
  socket1.disconnect();
  socket2.disconnect();

  // Short delay for server to register disconnect
  await new Promise((r) => setTimeout(r, 400));

  console.log('\n--- Gauge Reading After Disconnecting Both Clients ---');
  console.log(await fetchGauge());
}

run().catch(console.error);
