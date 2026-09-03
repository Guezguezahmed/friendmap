import { PrismaClient, SharingMode, FriendshipStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding FriendMap database...');

  // Clean existing tables in reverse dependency order
  await prisma.locationHistory.deleteMany();
  await prisma.locationSetting.deleteMany();
  await prisma.friendship.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash('password123', 10);

  // 1. Create Users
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

  const charlie = await prisma.user.create({
    data: {
      email: 'charlie@example.com',
      username: 'charlie',
      passwordHash,
      avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=charlie',
    },
  });

  const diana = await prisma.user.create({
    data: {
      email: 'diana@example.com',
      username: 'diana',
      passwordHash,
      avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=diana',
    },
  });

  const evan = await prisma.user.create({
    data: {
      email: 'evan@example.com',
      username: 'evan',
      passwordHash,
      avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=evan',
    },
  });

  console.log('Created 5 demo users.');

  // 2. Create Friendships
  const friendshipsData = [
    { requesterId: alice.id, addresseeId: bob.id, status: FriendshipStatus.ACCEPTED },
    { requesterId: alice.id, addresseeId: charlie.id, status: FriendshipStatus.ACCEPTED },
    { requesterId: alice.id, addresseeId: diana.id, status: FriendshipStatus.ACCEPTED },
    { requesterId: bob.id, addresseeId: charlie.id, status: FriendshipStatus.ACCEPTED },
    { requesterId: bob.id, addresseeId: diana.id, status: FriendshipStatus.ACCEPTED },
    { requesterId: diana.id, addresseeId: evan.id, status: FriendshipStatus.ACCEPTED },
    { requesterId: charlie.id, addresseeId: evan.id, status: FriendshipStatus.PENDING },
  ];

  for (const f of friendshipsData) {
    await prisma.friendship.create({ data: f });
  }
  console.log('Created demo friendships.');

  // 3. Create Location Settings
  await prisma.locationSetting.create({
    data: {
      userId: alice.id,
      mode: SharingMode.EVERYONE,
      allowList: [],
      blockList: [],
    },
  });

  await prisma.locationSetting.create({
    data: {
      userId: bob.id,
      mode: SharingMode.EVERYONE,
      allowList: [],
      blockList: [],
    },
  });

  await prisma.locationSetting.create({
    data: {
      userId: charlie.id,
      mode: SharingMode.SELECTED,
      allowList: [alice.id, bob.id],
      blockList: [],
    },
  });

  await prisma.locationSetting.create({
    data: {
      userId: diana.id,
      mode: SharingMode.EXCEPT,
      allowList: [],
      blockList: [evan.id],
    },
  });

  await prisma.locationSetting.create({
    data: {
      userId: evan.id,
      mode: SharingMode.GHOST,
      allowList: [],
      blockList: [],
    },
  });
  console.log('Created location settings for demo users.');

  // 4. Initial Location History entries (San Francisco coordinates)
  const now = new Date();
  const demoLocations = [
    { user: alice, lat: 37.7749, lng: -122.4194 },
    { user: bob, lat: 37.7833, lng: -122.4167 },
    { user: charlie, lat: 37.7690, lng: -122.4467 },
    { user: diana, lat: 37.8080, lng: -122.4177 },
    { user: evan, lat: 37.7599, lng: -122.4148 },
  ];

  for (const item of demoLocations) {
    // Add 3 historical points (1 hour ago, 30 min ago, now)
    for (let i = 2; i >= 0; i--) {
      const pointTime = new Date(now.getTime() - i * 30 * 60 * 1000);
      const jitter = (2 - i) * 0.001;
      await prisma.locationHistory.create({
        data: {
          userId: item.user.id,
          latitude: item.lat + jitter,
          longitude: item.lng + jitter,
          accuracy: 10.0,
          timestamp: pointTime,
        },
      });
    }
  }

  console.log('Seeded initial location histories.');
  console.log('Database seed completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
