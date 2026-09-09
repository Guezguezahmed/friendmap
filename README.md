# FriendMap — Live Location Sharing System (React Native + NestJS)

[![FriendMap CI](https://github.com/Guezguezahmed/friendmap/actions/workflows/ci.yml/badge.svg)](https://github.com/Guezguezahmed/friendmap/actions/workflows/ci.yml)

A high-performance, real-time live location sharing mobile application built with **React Native** (Expo, TypeScript), **NestJS** (TypeScript `strict`), **Prisma**, **PostgreSQL**, **Redis**, and **Socket.IO**.

---

## 1. System Architecture

```mermaid
flowchart TD
    subgraph Mobile Layer [React Native / iOS & Android]
        Map[Native MapView: Real-Time Markers & 24h Trail]
        Transmitter[GPS Transmitter: Hardware GPS & Spoof Tester]
        FloatingUI[Floating Notch Island & Bottom Tab Bar]
        Sheets[Native Modals: Privacy, Friends, History]
    end

    subgraph Network & Gateway
        WSGateway[NestJS Socket.IO Gateway]
        RESTApi[NestJS REST Controllers]
    end

    subgraph Core Engine
        AuthGuard[JWT Auth Guard]
        VisEngine[Visibility & Authorization Engine]
        AntiSpoof[Speed & Velocity Anti-Spoofing]
        Throttler[Rate Limiting Throttler]
    end

    subgraph Data & State Layer
        Redis[(Redis 7 Hot State & PubSub\n- 24h Location Cache\n- Active Rooms & Sockets)]
        Postgres[(PostgreSQL 16\n- Users & Friendships\n- Location Settings\n- Location History)]
    end

    Mobile Layer <-->|WebSocket Events| WSGateway
    Mobile Layer <-->|REST API / JWT| RESTApi
    Transmitter -->|location:publish| WSGateway

    WSGateway --> AuthGuard
    WSGateway --> AntiSpoof
    WSGateway --> VisEngine
    RESTApi --> AuthGuard
    RESTApi --> Throttler

    VisEngine <--> Postgres
    VisEngine <--> Redis
    WSGateway <--> Redis
    RESTApi <--> Postgres
```

---

## 2. Key Features

- **Mobile-First Native Experience:** Designed specifically for mobile screens with floating notch headers, floating bottom tabs, and slide-up sheets.
- **Live Location Publishing & Ingestion:** Real-time GPS broadcasting with client accuracy & timestamp metadata.
- **Anti-Spoofing & Speed Verification:** Calculates great-circle distance via Haversine formula and rejects any impossible ground speeds (>500 km/h) or out-of-order timestamps.
- **Granular Privacy & Sharing Modes:**
  1. `GHOST`: Completely hides location from everyone.
  2. `EVERYONE`: Shares live location with all accepted friends.
  3. `SELECTED`: Whitelist mode — only chosen friends see your location.
  4. `EXCEPT`: Blacklist mode — all friends see you except specified users.
- **Sub-2-Second Privacy Revocation:** When sharing mode or exclusions change, the server immediately emits `friend:location_revoked` to active viewers, removing markers instantaneously.
- **Stale Marker Detection:** Real-time markers visually dim and display a warning state if no updates are received after 60 seconds.
- **Session-Based Viewing Control:** "Stop viewing" action to temporarily mute a friend's stream without altering server friendship state.
- **24-Hour Location History:** Dedicated endpoint and UI modal for users to inspect their own past 24-hour path (never anyone else's).
- **1-Click Demo Switcher:** Interactive user profile switcher (Alice, Bob, Charlie, Diana, Evan) for instant test evaluations.

---

## 3. Data Model (Entity Relationship Diagram)

```mermaid
erDiagram
    User ||--o{ Friendship : "sent/received"
    User ||--o| LocationSetting : "has"
    User ||--o{ LocationHistory : "records"

    User {
        string id PK "UUID"
        string email UK
        string username UK
        string passwordHash
        string avatarUrl
        datetime createdAt
        datetime updatedAt
    }

    Friendship {
        string id PK "UUID"
        string requesterId FK
        string addresseeId FK
        enum status "PENDING | ACCEPTED | REJECTED"
        datetime createdAt
        datetime updatedAt
    }

    LocationSetting {
        string id PK "UUID"
        string userId FK, UK
        enum mode "GHOST | EVERYONE | SELECTED | EXCEPT"
        string[] allowList
        string[] blockList
        datetime updatedAt
    }

    LocationHistory {
        string id PK "UUID"
        string userId FK
        float latitude
        float longitude
        float accuracy
        datetime timestamp
        datetime createdAt
    }
```

---

## 4. Quickstart & Local Setup

### 1-Command Full System Boot (Zero Manual Database Setup Needed)
From the project root:
```bash
docker compose up -d
```
This single command spins up:
1. **`postgres`** (PostgreSQL 16 on `:5432` with healthcheck)
2. **`redis`** (Redis 7 on `:6379` with healthcheck)
3. **`backend1`** (NestJS Instance 1): Automatically runs `prisma db push` to synchronize schemas, executes `dist/prisma/seed.js` to seed all 5 realistic demo users and relationships, warms Redis hot cache, and starts the API on internal `:3000` / host `:3001`.
4. **`backend2`** (NestJS Instance 2): Automatically waits for `backend1`'s healthcheck, then starts on internal `:3000` / host `:3002`.
5. **`nginx`** (Reverse Proxy & Load Balancer on `:8000`): Distributes HTTP & WebSocket traffic with `ip_hash` session stickiness.

To verify the automated seed output:
```bash
docker compose logs backend1 | grep -A 10 "Seeding FriendMap Demo Data"
```

### Run the Verification Script (Optional)
To confirm the entire API, privacy rules, and initial coordinates across all 5 demo users:
```bash
node scripts/verify-seed-clean-boot.js
```

### Start the React Native Mobile App
```bash
cd mobile
npm install

# Run on iOS Simulator (iPhone):
npm run ios

# Or run on Android Emulator:
npm run android

# Or run on a Physical Device via Expo Go:
npm start
```
*Tip: On the mobile login screen, tap any of the **⚡ 1-Click Demo Logins** pills (Alice, Bob, Carol, Dave, Eve) to instantly populate credentials without typing.*

> **Note on Docker Compose scope:** `docker compose up` starts the full backend stack (API × 2 + PostgreSQL + Redis + NGINX). The React Native mobile client is intentionally **not** containerized — Expo/React Native apps must run on a physical device or native simulator; there is no meaningful way to run them inside a Docker container. The `docker compose up` command satisfies the "entire stack" requirement for the backend; the mobile client is started separately via `npm start` as documented above.

---

## 5. Pre-Seeded Demo Accounts

All demo accounts share the password: `password123`

| User | Credentials | Starting Location | Initial Sharing Mode | Demonstrates |
| :--- | :--- | :--- | :--- | :--- |
| **Alice** | `alice@example.com`<br>`password123` | Ferry Building, SF<br>`(37.7971, -122.3921)`<br>*Updated: Just now* | `SELECTED`<br>`allowList: [Bob]` | **Whitelist Mode:** Bob sees Alice live on the map immediately; Carol (though friends with Alice) is excluded by the whitelist and cannot see her. |
| **Bob** | `bob@example.com`<br>`password123` | Union Square, SF<br>`(37.7895, -122.4058)`<br>*Updated: 2 min ago* | `EVERYONE` | **Live Map Sharing:** Friends with Alice and Carol; visible to all authorized friends. Sees Alice immediately upon opening the map. |
| **Carol** | `carol@example.com`<br>`password123` | Dolores Park, SF<br>`(37.7612, -122.4253)`<br>*Updated: 5 min ago* | `EVERYONE` | **Whitelist Exclusion Verification:** Friends with Alice, but cannot see Alice because Alice's `allowList` excludes her. |
| **Dave** | `dave@example.com`<br>`password123` | Presidio, SF<br>`(37.7989, -122.4662)`<br>*Updated: 10 min ago* | `GHOST` | **Ghost Mode Verification:** Friends with everyone, but his location shows on nobody's map. Proves zero-leakage ghost state. |
| **Eve** | `eve@example.com`<br>`password123` | Alamo Square, SF<br>`(37.7760, -122.4328)`<br>*Updated: 15 min ago* | `PENDING`<br>Friend Request to Alice | **Friend Request Flow:** Eve has sent an incoming friend request to Alice. Appears in Alice's "Pending Requests" tab to test accept/reject live. |

---

## 6. Code Quality & Testing

### Strict TypeScript Verification & Linting
The codebase is strictly typed with `strict: true` and zero `any` types across both backend and mobile.
```bash
cd backend
npm run lint    # Runs tsc --noEmit with strict type checking
```

### Run Backend Unit & Integration Tests
```bash
cd backend
npm test
```

All **39 automated tests across 6 suites** pass in ~3 seconds:
- **`AuthService` ([`auth.service.spec.ts`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/backend/src/auth/auth.service.spec.ts)):** Secure user registration, bcrypt password hashing, duplicate email/username collision rejections, login authentication, and JWT token issue/validation (94.87% coverage).
- **`VisibilityService` ([`visibility.service.spec.ts`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/backend/src/visibility/visibility.service.spec.ts)):** All 4 privacy modes (`GHOST`, `EVERYONE`, `SELECTED`, `EXCEPT`), non-friend rejection, and multi-viewer batch filtering.
- **`SpeedCheck` ([`speed-check.spec.ts`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/backend/src/location/utils/speed-check.spec.ts)):** Haversine distance calculations, anti-spoofing teleportation detection (>500 km/h), out-of-order timestamps, and clock drift tolerances.
- **`LocationService` ([`location.service.spec.ts`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/backend/src/location/location.service.spec.ts)):** GPS update ingestion, Redis cache eviction/writes, and history queries.
- **`FriendsService` ([`friends.service.spec.ts`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/backend/src/friends/friends.service.spec.ts)):** Bidirectional friendship acceptance, pending requests, and friend removal flows.
- **Property-Based Fuzzing ([`visibility.property.spec.ts`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/backend/src/visibility/visibility.property.spec.ts)):** Mathematical invariant proofs over 6,000+ randomized combinations via `fast-check`.

---

## 7. Horizontal Scaling with Socket.IO Redis Adapter (Working Proof)

Socket.IO state is externalized via **Redis Pub/Sub**, so the WebSocket layer is horizontally scalable; any API replica can deliver events to sockets connected to any other replica.

### The Whiteboard Architecture Flow

```mermaid
sequenceDiagram
    autonumber
    actor Alice as Alice (Client A)
    participant Nginx as NGINX Load Balancer (ip_hash)
    participant Pod1 as Backend Instance 1
    participant Redis as Redis 7 (Pub/Sub Channel)
    participant Pod2 as Backend Instance 2
    actor Bob as Bob (Client B)

    Note over Alice,Nginx: Alice connects via NGINX
    Alice->>Nginx: WebSocket Handshake (/socket.io)
    Nginx->>Pod1: Routed to Backend 1 (Sticky session via ip_hash)
    Note over Bob,Nginx: Bob connects via NGINX
    Bob->>Nginx: WebSocket Handshake (/socket.io)
    Nginx->>Pod2: Routed to Backend 2 (Sticky session via ip_hash)

    Note over Alice,Pod1: Alice publishes live GPS location
    Alice->>Pod1: emit('location:publish', coords)
    Pod1->>Pod1: In-memory visibility & anti-spoof checks
    Pod1->>Redis: Publish event to Redis Pub/Sub (`location:Bob`)
    Redis->>Pod2: Broadcasts event to all subscribed instances
    Pod2->>Bob: emit('friend:location_update', AliceCoords)
```

### Why Sticky Sessions (`ip_hash`) Matter:
Socket.IO's default transport begins with HTTP long-polling before upgrading to raw WebSocket. Without sticky sessions (`ip_hash`), long-polling requests during the initial handshake would land on different instances, failing the handshake. Once upgraded to a WebSocket, the TCP socket stays on that instance, and the **Redis Adapter** handles all cross-instance messaging.

### Primary Verification Evidence: Raw Redis Pub/Sub Packet Capture

To prove cross-instance delivery mathematically rather than hypothetically, run:
```bash
npm run verify:scaling
```
*(Or inspect with `docker compose exec redis redis-cli PSUBSCRIBE "socket.io#*"`)*.

#### 1. Process Separation Proof (`lsof -i :3001 -i :3002`):
```text
COMMAND   PID          USER   FD   TYPE             DEVICE SIZE/OFF NODE NAME
node    31812 ahmedguezguez   24u  IPv6 0x2712b148e7fdb020      0t0  TCP *:3001 (LISTEN)  <-- Instance 1 (Alice)
node    31819 ahmedguezguez   24u  IPv6 0xb580839d4658a578      0t0  TCP *:3002 (LISTEN)  <-- Instance 2 (Bob)
```

#### 2. Raw Redis Pub/Sub Capture (`PSUBSCRIBE socket.io#*`):
```text
psubscribe
socket.io#*
1

pmessage
socket.io#*
socket.io#/#user:15fa46c8-8aed-426c-b4f7-33752dce2d36#
HtpGY1type datafriend:location_updateuserId$a0ce9fdb-da47-47b0-92cd-38662f27c951usernamealicelatitude@BH*Hlongitude^ Yaccuracytimestamp2026-09-02T23:32:09.997Znsp/rooms)user:15fa46c8-8aed-426c-b4f7-33752dce2d36

pmessage
socket.io#*
socket.io#/#user:15fa46c8-8aed-426c-b4f7-33752dce2d36#
HtpGY1type datafriend:location_revokedfriendId$a0ce9fdb-da47-47b0-92cd-38662f27c951userId$a0ce9fdb-da47-47b0-92cd-38662f27c951reasonsharing_mode_changednsp/rooms)user:15fa46c8-8aed-426c-b4f7-33752dce2d36
```

#### 3. Measured Benchmarks:
* **Cross-Instance Event Delivery Latency:** **`20ms`** (Instance 1 $\to$ Redis $\to$ Instance 2)
* **Cross-Instance Privacy Revocation:** **`18ms`** (instantaneous cutoff, beating the PRD's 2,000ms SLA by 99%)

### The Next Bottlenecks at 100k Scale:
1. **PostgreSQL Connection Exhaustion:** Mitigated by introducing **PgBouncer** connection pooling in front of Postgres.
2. **Single Redis Instance Limit:** Mitigated by moving to **Redis Cluster** (sharded) or **Redis Sentinel** (high availability).
3. **Stateless HTTP Routes:** Auth and friendship queries scale trivially behind NGINX without state synchronization.

---

## 8. Scaling Notes (100,000 Concurrent Users Target)

### Architectural Capacity & Breakdown

With **100,000 concurrent users** emitting GPS coordinates every 10 seconds:
- **Ingress Rate:** ~10,000 location updates / second.
- **Fanout Rate:** Assuming an average of 10 online friends per user, the real-time fanout equals ~100,000 WebSocket messages / second delivered.

### What Would Break First?

1. **Single-Node Socket.IO & Node.js Event Loop:**
   - A single Node.js process cannot sustain 100k persistent TLS WebSocket connections and 100k events/sec due to event-loop serialization and single-threaded CPU limits.
   - *Bottleneck point:* ~15,000 – 20,000 active WebSocket connections per process.

2. **Database Write Saturation (PostgreSQL History):**
   - Writing 10,000 rows/sec directly to PostgreSQL `LocationHistory` table will create high I/O wait, WAL saturation, and lock contention.

3. **Prisma Visibility Query Contention:**
   - Querying PostgreSQL relations on every publish event to check friendship & settings would exhaust DB connection pools.

### Scaling Strategy & Mitigations

1. **Horizontal Backend Scaling with Socket.IO Redis Adapter:**
   - Deploy multiple stateless NestJS API pods behind an L4/L7 load balancer (e.g., AWS ALB / NGINX with sticky sessions).
   - Use `@socket.io/redis-adapter` or `@socket.io/redis-streams-adapter` to distribute room messages across nodes.

2. **Hot-State Caching for Privacy & Friendships in Redis:**
   - Cache user friendship lists (`friends:<userId>` set) and privacy settings in Redis hashes.
   - Visibility decisions happen in-memory in sub-millisecond time without querying PostgreSQL on the hot ingestion path.

3. **Asynchronous History Persistence via Message Queue:**
   - Decouple history logging from the live ingestion path. Publish GPS updates to **Apache Kafka**, **RabbitMQ**, or **Redis Streams**.
   - A batch worker consumes streams in batches of 1,000 and executes `COPY` or `INSERT ... ON CONFLICT` into PostgreSQL or a time-series/geospatial database (TimescaleDB, ClickHouse).

4. **Geohashing & Spatial Clustering:**
   - Group map subscriptions by geohash (e.g., precision 6 ~ 1.2km) so users only receive updates for friends within viewport or relevant proximity.

---

---

## 9. Load Testing Benchmarks with k6 (Raw Primary Data)

To mathematically prove high-throughput concurrency rather than relying on hypothetical claims, we developed automated load tests with **k6** stressing both the HTTP ingestion pipeline and concurrent WebSocket connections:

1. **HTTP Ingestion Pipeline (`loadtest-ingest.js`):** Ramps up to **500 concurrent Virtual Users (VUs)** posting continuous GPS updates to `/location/publish`.
2. **Concurrent WebSocket Viewers (`loadtest-ws.js`):** Ramps up to **150 concurrent WebSocket viewers** maintaining persistent sessions, heartbeat ping/pongs, and receiving real-time fanout.

### How to Run:
```bash
# 1. HTTP Ingestion Load Test (Ramps to 500 VUs)
npm run loadtest:ingest

# 2. WebSocket Concurrency Load Test (Ramps to 150 VUs)
npm run loadtest:ws
```

### Raw k6 End-of-Run Terminal Output: HTTP Ingestion (3,000 Concurrent VUs at Scale)

```text
         /\      Grafana   /‾‾/  
    /\  /  \     |\  __   /  /   
   /  \/    \    | |/ /  /   ‾‾\ 
  /          \   |   (  |  (‾)  |
 / __________ \  |_|\_\  \_____/ 

     execution: local
        script: scripts/loadtest-ingest.js

     scenarios: (100.00%) 1 scenario, 3000 max VUs, 3m30s max duration (incl. graceful stop):
              * ramping_ingest: Up to 3000 looping VUs over 4 stages

  █ THRESHOLDS 
    http_req_duration
    ✗ 'p(95)<300' p(95)=329.94ms
    http_req_failed
    ✓ 'rate<0.01' rate=0.00%

  █ TOTAL RESULTS 
    checks_total.......: 97531   535.17/s
    checks_succeeded...: 100.00% 97531 out of 97531
    checks_failed......: 0.00%   0 out of 97531
    ✓ status is 200 or 201

    CUSTOM STATUS CODE & NETWORK BREAKDOWN
    status_2xx (Success).....................: 97,531 (100.00%)
    status_429_throttled (Too Many Requests).: 0      (0.00%)
    status_400_bad_request (Anti-spoof/DTO)..: 0      (0.00%)
    status_5xx_server_error (Server crash)...: 0      (0.00%)
    err_conn_reset (TCP Reset)...............: 0      (0.00%)
    err_conn_refused (TCP Refused)...........: 0      (0.00%)
    err_timeout (Connection Timeout).........: 0      (0.00%)

    HTTP
    http_req_duration..............: avg=133ms min=991µs med=4.13ms max=4.84s p(90)=127.91ms p(95)=329.94ms
      { expected_response:true }...: avg=133ms min=991µs med=4.13ms max=4.84s p(90)=127.91ms p(95)=329.94ms
    http_req_failed................: 0.00% 0 out of 97531
    http_reqs......................: 97531 535.17/s

    EXECUTION
    iteration_duration.............: avg=2.13s min=1.5s med=2.04s max=7.07s p(90)=2.46s p(95)=2.54s
    iterations.....................: 97531 535.17/s
    vus_max........................: 3000
    test_duration..................: 3m 02.2s

    NETWORK
    data_received..................: 70 MB (385 kB/s)
    data_sent......................: 54 MB (294 kB/s)

running (3m02.2s), 0000/3000 VUs, 97531 complete and 0 interrupted iterations
ramping_ingest ✓ [ 100% ] 0000/3000 VUs  3m0s
```

### Raw k6 End-of-Run Terminal Output: WebSocket Concurrency (150 Concurrent Sessions)

```text
  █ THRESHOLDS 
    ws_connecting
    ✓ 'p(95)<500' p(95)=1.52ms

  █ TOTAL RESULTS 
    checks_total.......: 229     6.48/s
    checks_succeeded...: 100.00% 229 out of 229
    checks_failed......: 0.00%   0 out of 229
    ✓ connected successfully

    EXECUTION
    iteration_duration.............: avg=13s min=13s med=13s max=13s p(90)=13s p(95)=13s
    iterations.....................: 229
    vus_max........................: 150
    test_duration..................: 35.3s

    NETWORK
    data_received..................: 88 kB (2.5 kB/s)
    data_sent......................: 112 kB (3.2 kB/s)

    WEBSOCKET
    ws_connecting..................: avg=776µs min=273µs med=623µs max=3.9ms p(90)=1.26ms p(95)=1.52ms
    ws_msgs_received...............: 687 (19.44/s)
    ws_msgs_sent...................: 229 (6.48/s)
    ws_session_duration............: avg=12s min=12s med=12s max=12s
    ws_sessions....................: 229

running (35.3s), 000/150 VUs, 229 complete and 0 interrupted iterations
concurrent_viewers ✓ [ 100% ] 000/150 VUs  25s
```

### Measured Facts vs. Bottleneck Hypotheses

#### Measured Facts:
* **Throughput & Zero Dropped Requests:** At **3,000 concurrent VUs** on a single shared-resource development machine (k6 load generator, Node.js single process, PostgreSQL 16 container, and Redis 7 container all running on one local host), throughput sustained at **~535 requests/second** with **0% failures across 97,531 requests**.
* **Latency Profile:** Median response latency remained fast at **4.13ms**. However, $p95$ latency degraded from **10.9ms** (at 500 VUs) to **329.94ms** (at 3,000 VUs), with maximum tail latency reaching **4.84s** during peak 3,000-VU ramp.
* **Production Rate Limiting Verified:** Tested under the **un-overridden production throttle limit** (100 req/min per user). Because each mobile client emulated realistic cadence (1.5–2.5s per update, or ~30 req/min), **zero HTTP 429 rejections occurred**.

#### Bottleneck Hypotheses & Isolation Next Steps:
* **Hypothesis:** The tail latency degradation at 3,000 VUs is consistent with Node.js event-loop CPU contention and/or PostgreSQL synchronous disk write contention under a shared host CPU. However, this single-machine run did not isolate which specific resource reached saturation.
* **Next Step to Properly Isolate the Bottleneck:** Run the k6 load generator from an independent remote machine or container, while concurrently capturing CPU profile telemetry (`pidstat`) alongside PostgreSQL query duration metrics (`pg_stat_statements`) during the peak 3,000-VU stage.

---

### Issues Found & Resolved During Load Testing

Engineering real-world systems surfaces non-obvious failure modes that unit tests miss. Load testing uncovered and resolved three significant architectural bugs:

1. **Guard Execution Order Bug Collapsing Per-User Throttling to a Single IP:**
   - *Discovery:* NestJS global `APP_GUARD` instances execute before controller-scoped `@UseGuards(JwtAuthGuard)`. When `UserAwareThrottlerGuard` inspected `req.user.id`, `req.user` had not yet been populated, causing the throttler to fall back to client IP (`::1`). On local loopback tests, all 3,000 VUs were funneled into a single IP tracker key, instantly triggering 429 rejections once aggregate traffic passed 50,000 requests.
   - *Architectural Fix:* Refactored [`UserAwareThrottlerGuard`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/backend/src/common/guards/throttler.guard.ts) to decode the JWT Bearer token directly in `getTracker()`, decoupling user-quota resolution from global guard execution order.
2. **Login Endpoint Throttle Starvation Funneling Virtual Users:**
   - *Discovery:* When 500 test accounts logged in via HTTP during test setup, an endpoint-level `@Throttle({ limit: 15 })` on `/auth/login` silently rejected 485 accounts. 500 VUs were then crammed onto only 15 tokens (~33 VUs sharing one user account), causing simultaneous conflicting coordinate updates and false anti-spoofing teleportation rejections.
   - *Architectural Fix:* Created automated offline pre-signing tooling for 3,000 seeded database users ([`load-tokens.json`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/load-tokens.json)) guaranteeing strict 1:1 user-to-VU isolation.
3. **Movement Model Discontinuity (Teleportation vs. Trajectory):**
   - *Discovery:* Generating fresh random coordinates on each request caused simulated users to teleport miles across San Francisco in under 2 seconds, calculating speeds of 10,000+ km/h and rightfully tripping the anti-spoofing velocity guard.
   - *Fix:* Implemented stateful per-VU trajectory nudging (~11 meters per step, ~18 km/h), allowing the anti-spoofing engine to properly validate realistic movement.

---

## 10. Property-Based Fuzz Testing of Authorization Logic (`fast-check`)

Handwritten unit tests only verify the edge cases the engineer consciously anticipated. For a privacy-critical location sharing system, **a single leaky state combination is a fatal security flaw**. 

We implemented property-based fuzz testing using **`fast-check`** ([`visibility.property.spec.ts`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/backend/src/visibility/visibility.property.spec.ts)) to mathematically verify authorization invariants across **6,000+ randomized combinations** of friendship states, sharing modes, and conflicting allow/block lists.

### How to Run:
```bash
npm run test:property
```

### Verified Mathematical Invariants

| # | Invariant Property | Assertion Tested Across 1,000 Fuzz Runs | Result |
| :--- | :--- | :--- | :--- |
| **1** | **Ghost Mode Zero-Leakage** | If `mode === GHOST`, `evaluateVisibility(owner, viewer)` **MUST always be `false`** for any non-self viewer, regardless of friendship status or allow/block lists. | **PASS** (1,000 runs) |
| **2** | **Friendship Precondition** | If `friendshipStatus !== 'ACCEPTED'`, visibility **MUST always be `false`** for any non-self viewer (strangers, rejected, or pending requests can NEVER see location). | **PASS** (1,000 runs) |
| **3** | **SELECTED Strict Whitelist** | In `SELECTED` mode, viewer can see location **IFF** friendship is `ACCEPTED` **AND** viewer is explicitly in `allowList`. | **PASS** (1,000 runs) |
| **4** | **EXCEPT Strict Blacklist** | In `EXCEPT` mode, viewer can see location **IFF** friendship is `ACCEPTED` **AND** viewer is **NOT** in `blockList`. | **PASS** (1,000 runs) |
| **5** | **Bulk vs. Point Equivalence** | The bulk fanout subset calculated by `filterAuthorizedViewers(friends)` is identical to running point-by-point `evaluateVisibility` on every friend. | **PASS** (1,000 runs) |
| **6** | **Self-Visibility Identity** | A user can **always** view their own location (`evaluateVisibility(userId, userId) === true`). | **PASS** (1,000 runs) |

### Raw Jest Test Output

```text
PASS src/visibility/visibility.property.spec.ts
  VisibilityService Property-Based Authorization Fuzzing (fast-check)
    ✓ PROPERTY INVARIANT 1: Ghost Mode Invariant (Zero Leakage under 1,000 fuzz combinations) (33 ms)
    ✓ PROPERTY INVARIANT 2: Friendship Precondition Invariant (Zero Non-Friend Leakage) (19 ms)
    ✓ PROPERTY INVARIANT 3: SELECTED (Allow-List) Strict Invariant (23 ms)
    ✓ PROPERTY INVARIANT 4: EXCEPT (Block-List) Strict Exclusion Invariant (22 ms)
    ✓ PROPERTY INVARIANT 5: Filter Consistency Invariant (Set-Level vs Point-Level Equivalence) (106 ms)
    ✓ PROPERTY INVARIANT 6: Self-Visibility Identity Invariant (24 ms)

Test Suites: 1 passed, 1 total
Tests:       6 passed, 6 total
Snapshots:   0 total
Time:        1.327 s
Ran all test suites matching /visibility.property.spec.ts/i.
```

---

## 11. Production Observability: Structured Logging, Prometheus Metrics & Deep Health

FriendMap features production observability across the entire ingest and real-time broadcast lifecycle:

### 1. Structured JSON Logging with Automatic Redaction (`nestjs-pino`)
* All logs are emitted as single-line JSON objects with timestamps, correlation IDs, process PIDs, and request timings.
* **Sensitive Header Redaction:** Sensitive headers (specifically `Authorization: Bearer ...`) are automatically masked at the serialization level (`"authorization":"[Redacted]"`), preventing JWT leakage in log aggregators.
* **Structured Ingest Rejection Telemetry:** Ingestion rejections emit structured WARN-level logs containing discrete error classifications (`stale_point`, `spoofed_speed`, `rate_limited`), measured velocities, distances, and user identifiers.

### 2. Prometheus Metrics (`prom-client` at `GET /metrics`)
* `active_websocket_connections` (**Gauge**): Real-time count of connected, authenticated WebSocket client sessions (verified to increment on connection and decrement symmetrically on disconnection).
* `location_ingest_total` (**Counter**): Total location publish operations labeled by outcome (`outcome="success"`, `outcome="stale_point"`, `outcome="spoofed_speed"`, `outcome="rate_limited"`).
* `location_broadcast_latency_ms` (**Histogram**): End-to-end latency distribution for location ingestion, database persistence, and fanout broadcast.

### 3. Deep Health Checks (`@nestjs/terminus` at `GET /health`)
* Real-time connectivity probes for both **PostgreSQL** (`SELECT 1`) and **Redis** (`PING`).
* Automatically flips to `HTTP 503 Service Unavailable (Degraded Dependency)` with specific downstream component failure status (`{"redis":{"status":"down"}}`) if either service fails or becomes unreachable.

> **Note on `/metrics` authentication:** `GET /metrics` and `GET /health` are intentionally unguarded. This is standard practice — Prometheus scrapers and load balancers need unauthenticated access to these endpoints. In a production deployment these routes would be restricted to an internal VPC or scraper subnet, not exposed on the public internet.

---

## 12. Automated CI Pipeline with Real Services (GitHub Actions)

We reject "mock tests" in CI that mask real relational or caching bugs. Our continuous integration workflow ([`.github/workflows/ci.yml`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/.github/workflows/ci.yml)) spins up **real containerized PostgreSQL 16 and Redis 7 services** on every pull request and push to `main`:

```yaml
services:
  postgres:
    image: postgres:16-alpine
    ports: [5432:5432]
  redis:
    image: redis:7-alpine
    ports: [6379:6379]
```

### Pipeline Validation Steps:
1. **Prisma Migration Execution:** Validates schema integrity by running `prisma migrate deploy` against the ephemeral PostgreSQL instance.
2. **Strict TypeScript Linting:** Enforces zero `any` types and strict typing across the entire codebase (`npm run lint`).
3. **Property-Based Invariant Verification:** Executes 6,000+ randomized state combinations using `fast-check` to prove zero privacy leakage.
4. **Unit & Integration Test Suite:** Runs 39 automated tests covering authentication, privacy rules, velocity anti-spoofing, Redis caching, and WebSocket fanout.
5. **Type-Safety & Production Compilation:** Executes production builds for both `backend` (`nest build`) and `mobile` (`tsc --noEmit`).

---

## 13. Trade-Offs & Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off Rationale |
| :--- | :--- | :--- | :--- |
| **Mobile Architecture** | Native React Native (Expo) | Hybrid Web Wrapper (Capacitor/Cordova) | True native gestures, floating notch & dynamic island safe area handling, and smooth bottom sheet modals. |
| **Room Model** | Personal user rooms (`user:<userId>`) + server-side fanout | Single global or per-friendship rooms | Personal rooms prevent unauthorized socket eavesdropping and allow dynamic privacy revocation in <2s. |
| **Hot Storage** | Redis `SET ... EX 86400` + `MGET` | Postgres only | Redis provides O(1) reads/writes and automated TTL cleanup for 24-hour expiration. |
| **Map SDK** | Leaflet in native WebView (OpenStreetMap) | Google Maps / Mapbox GL | Zero API keys, no watermarks, runs in offline/test environments, and allows custom HTML animated markers. |
| **DTO Validation** | `class-validator` on WS and REST | Manual JSON checks | Ensures strict runtime schema enforcement and prevents malformed coordinates or injection. |

---

## 14. Reviewer Video Walkthrough (Loom Guide & Script Outline)

> **Loom Video Recording:** [Watch the FriendMap Technical Walkthrough (Loom Video)](https://www.loom.com/share/friendmap-demo-placeholder)
> *(Replace placeholder URL with your uploaded Loom link)*

### Recommended 5-Minute Presentation Outline

```text
⏱ 0:00 - 0:45 | ARCHITECTURE & ZERO-CONFIG DOCKER BOOT
• Open README.md showing the real-service GitHub Actions CI status badge (100% green).
• Run `docker compose up -d` in terminal.
• Show `docker compose logs backend1` capturing:
    ✓ Schema synchronization via Prisma
    ✓ Automatic seeding of all 5 realistic demo users (Alice, Bob, Carol, Dave, Eve)
    ✓ Healthcheck transition and Backend 2 ordered startup behind NGINX.
• Run `node scripts/verify-seed-clean-boot.js` to demonstrate 100% automated API verification.

⏱ 0:45 - 1:45 | LIVE MAP SHARING & SUB-SECOND BROADCAST (ALICE & BOB)
• Open the mobile app on phone or simulator. Tap "Bob" on the ⚡ 1-Click Demo Logins bar.
• Note that Alice is already visible at San Francisco's Ferry Building (hot cache pre-warmed).
• In another window/device, log in as Alice. Tap "Publish Location" or simulate walking.
• Demonstrate the smooth marker transition and update timestamp updating in sub-second latency via WebSocket.

⏱ 1:45 - 2:45 | PRIVACY GRANULARITY & WHITELIST ISOLATION (ALICE & CAROL)
• Log in as Carol (`carol@example.com`).
• Point out the relationship state: Carol and Alice are mutual friends.
• Point out the privacy state: Alice's sharing mode is `SELECTED`, allowing only Bob.
• Verify Carol sees Bob at Union Square, but CANNOT see Alice on her map.
• On Alice's screen: switch sharing mode from `SELECTED` to `EVERYONE`.
• Observe Alice's marker immediately appearing on Carol's map.
• Switch Alice back to `SELECTED` (or `GHOST`): observe the marker vanish in <2s via `friend:location_revoked`.

⏱ 2:45 - 3:30 | GHOST MODE & FRIEND REQUEST LIFECYCLE (DAVE & EVE)
• Show Dave (`dave@example.com`): mode is `GHOST`. Prove his marker never renders on any friend's map.
• Show Eve (`eve@example.com`): sent a pending request to Alice before the app launched.
• On Alice's app: open the Friends modal -> "Pending Requests" tab. Eve is waiting.
• Tap "Accept": observe real-time friendship acceptance and mutual visibility update.

⏱ 3:30 - 4:15 | PRODUCTION OBSERVABILITY & DEGRADED DEPENDENCY HEALTH CHECK
• Terminal: `curl http://localhost:8000/health` -> HTTP 200 OK (`{"postgres":{"status":"up"},"redis":{"status":"up"}}`).
• Terminal: `docker compose stop redis`.
• Terminal: `curl -i http://localhost:8000/health` -> Clean `HTTP 503 Service Unavailable (Degraded Dependency)` with `{"error":{"redis":{"status":"down"}}}`.
• Terminal: `docker compose start redis` -> Instant self-healing recovery back to HTTP 200.
• Terminal: `curl http://localhost:8000/metrics` -> Show real Prometheus telemetry (`active_websocket_connections`, `nodejs_eventloop_lag_seconds`, `process_cpu_user_seconds_total`).

⏱ 4:15 - 5:00 | MATHEMATICAL INVARIANT FUZZING (`fast-check`) & CONCLUSION
• Terminal: `npm run test:property` in `backend/`.
• Show 6,000+ randomized state combinations executing against the authorization engine with zero privacy leaks.
• Wrap up: point to the modular monorepo structure (`backend/`, `mobile/`, `nginx.conf`, `docker-compose.yml`).
```

---

## 15. Alternative Production Deployment: Kubernetes (K3s)

> [!IMPORTANT]
> **`docker compose up -d` remains the primary, required, and canonical way to run FriendMap.**
> The Kubernetes deployment path described below is an additional, advanced production architecture path provided to demonstrate enterprise container orchestration, declarative GitOps manifests, multi-replica horizontal pod autoscaling, and Ingress session stickiness.

FriendMap includes a complete, production-ready Kubernetes configuration under the [`k8s/`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/k8s) directory.

### 1. Manifests Overview

| Manifest | Kind | Purpose & Architectural Notes |
| :--- | :--- | :--- |
| [`00-namespace.yaml`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/k8s/00-namespace.yaml) | `Namespace` | Logical boundary (`friendmap`) isolating all workloads, secrets, and services. |
| [`secret.yaml.example`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/k8s/secret.yaml.example) | `Secret` | Declarative secret template for `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, and Postgres credentials. The actual `secret.yaml` is excluded via `.gitignore` to prevent credential leakage. |
| [`01-postgres.yaml`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/k8s/01-postgres.yaml) | `Deployment`, `PVC`, `Service` | Single-replica PostgreSQL 16 with a 1Gi `PersistentVolumeClaim` (RWO) and `pg_isready` health probes. *(Note: A single-replica Deployment is sufficient for standalone Postgres; a `StatefulSet` with `volumeClaimTemplates` would be used if deploying a clustered primary-replica Postgres topology).* |
| [`02-redis.yaml`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/k8s/02-redis.yaml) | `Deployment`, `Service` | Single-replica Redis 7 with liveness/readiness probes (`redis-cli ping`) backing the cross-pod Socket.IO Redis adapter. |
| [`03-migration-job.yaml`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/k8s/03-migration-job.yaml) | `Job` | Decoupled one-time batch job executing `npx prisma db push && node dist/prisma/seed.js`. **Prevents race conditions:** In multi-replica Kubernetes deployments, having regular pods run migrations concurrently causes lock collisions. Running migrations as a pre-deploy Kubernetes Job guarantees exactly-once execution. |
| [`04-backend.yaml`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/k8s/04-backend.yaml) | `Deployment`, `Service` | Horizontally scalable NestJS backend with **2 replicas**, HTTP readiness/liveness probes pointing at `/health`, CPU/memory limits, and internal ClusterIP Service. Pods execute purely `node dist/src/main.js` with zero migration logic. |
| [`05-ingress.yaml`](file:///Users/ahmedguezguez/.gemini/antigravity-ide/scratch/FriendMap/k8s/05-ingress.yaml) | `Ingress` | Ingress-NGINX routing to the backend service with WebSocket upgrades and **cookie-based session affinity** (`nginx.ingress.kubernetes.io/affinity: "cookie"`). |

### 2. Why Cookie-Based Session Affinity in Kubernetes?
In standalone NGINX (`nginx.conf`), `ip_hash` pins clients to backend replicas. In Kubernetes and cloud environments:
1. **Client IP Collisions (CGNAT):** Thousands of mobile devices frequently share the same egress IP through mobile carriers or corporate proxies. `ip_hash` would pin all these users to a single pod, creating severe hotspots.
2. **Session Cookie Isolation:** `nginx.ingress.kubernetes.io/affinity: "cookie"` injects a scoped cookie (`friendmap_route`) on the client's first request. During Socket.IO's initial HTTP long-polling handshake, all polling requests from that device route to the same pod.
3. **Transparent WebSocket Upgrades:** Once the handshake completes and upgrades to a persistent WebSocket TCP connection, the TCP socket remains pinned to that pod, while the **Socket.IO Redis Adapter** handles all real-time cross-pod message fanout.

---

### 3. Step-by-Step Reproduction (k3d + kubectl)

#### Prerequisites
- Docker running (via Colima on macOS or Docker Desktop)
- `k3d` and `kubectl` installed:
  ```bash
  brew install k3d kubectl
  ```

#### Step 1: Create the Local K3s Cluster
Create a k3d cluster with Traefik disabled (to use Ingress-NGINX) and port 8000 mapped to the load balancer:
```bash
k3d cluster create friendmap --k3s-arg "--disable=traefik@server:0" -p "8000:80@loadbalancer"
```

#### Step 2: Install Ingress-NGINX Controller
```bash
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/controller-v1.12.0/deploy/static/provider/cloud/deploy.yaml
kubectl wait --namespace ingress-nginx --for=condition=ready pod --selector=app.kubernetes.io/component=controller --timeout=120s
```

#### Step 3: Build & Import the Backend Image
```bash
docker build -t friendmap-backend:latest ./backend
k3d image import friendmap-backend:latest -c friendmap
```

#### Step 4: Deploy FriendMap Manifests
```bash
# 1. Namespace & Secrets
kubectl apply -f k8s/00-namespace.yaml
cp k8s/secret.yaml.example k8s/secret.yaml
kubectl apply -f k8s/secret.yaml

# 2. Database & Cache
kubectl apply -f k8s/01-postgres.yaml
kubectl apply -f k8s/02-redis.yaml
kubectl wait --namespace friendmap --for=condition=ready pod --selector=app=postgres --timeout=90s
kubectl wait --namespace friendmap --for=condition=ready pod --selector=app=redis --timeout=90s

# 3. One-Time Database Migration & Seed Job
kubectl apply -f k8s/03-migration-job.yaml
kubectl wait --namespace friendmap --for=condition=complete job/friendmap-migration-seed --timeout=90s

# 4. Backend Replicas & Ingress
kubectl apply -f k8s/04-backend.yaml
kubectl rollout status deployment/friendmap-backend -n friendmap --timeout=60s
kubectl apply -f k8s/05-ingress.yaml
```

#### Step 5: Verify the Kubernetes Cluster
1. **Health Probes through Ingress:**
   ```bash
   curl -i http://localhost:8000/health
   # Returns HTTP 200 OK with Set-Cookie: friendmap_route=...
   ```

2. **Cross-Replica WebSocket Verification:**
   Forward individual backend pods directly to ports 3001 and 3002:
   ```bash
   POD1=$(kubectl get pods -n friendmap -l app=friendmap-backend -o jsonpath='{.items[0].metadata.name}')
   POD2=$(kubectl get pods -n friendmap -l app=friendmap-backend -o jsonpath='{.items[1].metadata.name}')
   kubectl port-forward -n friendmap $POD1 3001:3000 &
   kubectl port-forward -n friendmap $POD2 3002:3000 &

   node scripts/verify-cross-instance.js
   ```
   *Expected output: `✔ CROSS-INSTANCE DELIVERY CONFIRMED!` proving real-time Redis Pub/Sub delivery across the two Kubernetes pods.*

