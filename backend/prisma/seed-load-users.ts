import { PrismaClient, Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('password123', 10);
  console.log('Seeding 3,000 load test users into PostgreSQL...');

  const usersData: Prisma.UserCreateManyInput[] = [];
  for (let i = 1; i <= 3000; i++) {
    usersData.push({
      email: `loaduser_${i}@benchmark.com`,
      username: `loaduser_${i}`,
      passwordHash,
      avatarUrl: `https://api.dicebear.com/7.x/bottts/svg?seed=loaduser_${i}`,
    });
  }

  // Use createMany with skipDuplicates in chunks of 500 for high speed
  for (let i = 0; i < usersData.length; i += 500) {
    const chunk = usersData.slice(i, i + 500);
    await prisma.user.createMany({
      data: chunk,
      skipDuplicates: true,
    });
  }

  const count = await prisma.user.count({
    where: { username: { startsWith: 'loaduser_' } },
  });
  console.log(`Total load test users in PostgreSQL: ${count}`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
