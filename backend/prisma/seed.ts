import { PrismaClient, SharingMode, FriendshipStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import Redis from 'ioredis';

const prisma = new PrismaClient();
const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

async function main() {
  console.log('--- Seeding FriendMap Demo Data ---');

  // 1. Clean existing demo and load-test data in reverse dependency order
  await prisma.locationHistory.deleteMany();
  await prisma.locationSetting.deleteMany();
  await prisma.friendship.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash('password123', 10);

  // 2. Create 5 realistic named demo users
  const alice = await prisma.user.create({
    data: {
      email: 'alice@example.com',
      username: 'alice',
      passwordHash,
      avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=alice',
    },
  });

  const bob = await prisma.user.create({
    data: {
      email: 'bob@example.com',
      username: 'bob',
      passwordHash,
      avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=bob',
    },
  });

  const carol = await prisma.user.create({
    data: {
      email: 'carol@example.com',
      username: 'carol',
      passwordHash,
      avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=carol',
    },
  });

  const dave = await prisma.user.create({
    data: {
      email: 'dave@example.com',
      username: 'dave',
      passwordHash,
      avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=dave',
    },
  });

  const eve = await prisma.user.create({
    data: {
      email: 'eve@example.com',
      username: 'eve',
      passwordHash,
      avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=eve',
    },
  });

  console.log('✓ Created 5 demo users: Alice, Bob, Carol, Dave, Eve');

  // 3. Create Friendships
  // - Alice & Bob: ACCEPTED (Alice shares with Bob via SELECTED list)
  // - Alice & Carol: ACCEPTED (Carol is excluded from Alice's SELECTED list)
  // - Dave: friends with Alice, Bob, Carol (ACCEPTED), but in GHOST mode
  // - Eve: PENDING friend request sent to Alice
  const friendships = [
    { requesterId: alice.id, addresseeId: bob.id, status: FriendshipStatus.ACCEPTED },
    { requesterId: alice.id, addresseeId: carol.id, status: FriendshipStatus.ACCEPTED },
    { requesterId: dave.id, addresseeId: alice.id, status: FriendshipStatus.ACCEPTED },
    { requesterId: dave.id, addresseeId: bob.id, status: FriendshipStatus.ACCEPTED },
    { requesterId: dave.id, addresseeId: carol.id, status: FriendshipStatus.ACCEPTED },
    { requesterId: bob.id, addresseeId: carol.id, status: FriendshipStatus.ACCEPTED },
    { requesterId: eve.id, addresseeId: alice.id, status: FriendshipStatus.PENDING },
  ];

  for (const f of friendships) {
    await prisma.friendship.create({ data: f });
  }
  console.log('✓ Created friendships (Alice-Bob, Alice-Carol, Dave-All, Eve-Alice PENDING)');

  // 4. Create Location Settings demonstrating every privacy mode
  // Alice: SELECTED mode, only Bob is in allowList (Carol excluded)
  await prisma.locationSetting.create({
    data: {
      userId: alice.id,
      mode: SharingMode.SELECTED,
      allowList: [bob.id],
      blockList: [],
    },
  });

  // Bob: EVERYONE mode (Alice & Carol can see Bob)
  await prisma.locationSetting.create({
    data: {
      userId: bob.id,
      mode: SharingMode.EVERYONE,
      allowList: [],
      blockList: [],
    },
  });

  // Carol: EVERYONE mode
  await prisma.locationSetting.create({
    data: {
      userId: carol.id,
      mode: SharingMode.EVERYONE,
      allowList: [],
      blockList: [],
    },
  });

  // Dave: GHOST mode (shows on nobody's map)
  await prisma.locationSetting.create({
    data: {
      userId: dave.id,
      mode: SharingMode.GHOST,
      allowList: [],
      blockList: [],
    },
  });

  // Eve: EVERYONE mode
  await prisma.locationSetting.create({
    data: {
      userId: eve.id,
      mode: SharingMode.EVERYONE,
      allowList: [],
      blockList: [],
    },
  });
  console.log('✓ Configured privacy settings (Alice: SELECTED [Bob], Dave: GHOST)');

  // 5. Seed Real Coordinates in San Francisco with staggered timestamps
  const now = Date.now();
  const demoLocations = [
    {
      user: alice,
      lat: 37.7955, // SF Ferry Building
      lng: -122.3937,
      minutesAgo: 0, // "just now"
      name: 'Ferry Building',
    },
    {
      user: bob,
      lat: 37.7879, // Union Square
      lng: -122.4074,
      minutesAgo: 2, // "2 min ago"
      name: 'Union Square',
    },
    {
      user: carol,
      lat: 37.7596, // Mission Dolores Park
      lng: -122.4269,
      minutesAgo: 5, // "5 min ago"
      name: 'Dolores Park',
    },
    {
      user: dave,
      lat: 37.7989, // Presidio (Ghost)
      lng: -122.4662,
      minutesAgo: 10, // "10 min ago"
      name: 'The Presidio',
    },
    {
      user: eve,
      lat: 37.7763, // Painted Ladies (Pending)
      lng: -122.4328,
      minutesAgo: 15, // "15 min ago"
      name: 'Alamo Square',
    },
  ];

  for (const loc of demoLocations) {
    const pointTimestamp = new Date(now - loc.minutesAgo * 60 * 1000);

    // Warm up Redis hot cache (24h TTL)
    const cachedPayload = {
      userId: loc.user.id,
      latitude: loc.lat,
      longitude: loc.lng,
      accuracy: 8.5,
      timestamp: pointTimestamp.toISOString(),
    };
    await redis.set(`location:${loc.user.id}`, JSON.stringify(cachedPayload), 'EX', 86400);

    // Insert 3 trailing historical points for breadcrumb trail
    for (let i = 2; i >= 0; i--) {
      const historicalTime = new Date(pointTimestamp.getTime() - i * 10 * 60 * 1000);
      const jitter = (2 - i) * 0.0008;
      await prisma.locationHistory.create({
        data: {
          userId: loc.user.id,
          latitude: loc.lat + jitter,
          longitude: loc.lng + jitter,
          accuracy: 8.5,
          timestamp: historicalTime,
        },
      });
    }
  }

  console.log('✓ Seeded locations in San Francisco & warmed Redis hot cache:');
  console.log('   - Alice: Ferry Building (just now)');
  console.log('   - Bob: Union Square (2 min ago)');
  console.log('   - Carol: Dolores Park (5 min ago)');
  console.log('   - Dave: Presidio (10 min ago, GHOST)');
  console.log('   - Eve: Alamo Square (15 min ago, PENDING)');

  console.log('--- FriendMap Database Seed Complete ---');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    redis.disconnect();
  });
