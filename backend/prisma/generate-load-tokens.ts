import { PrismaClient } from '@prisma/client';
import * as jwt from 'jsonwebtoken';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET || 'friendmap-super-secret-jwt-key-2026';

async function main() {
  console.log('Generating 3,000 pre-signed load test tokens...');

  const users = await prisma.user.findMany({
    where: {
      username: {
        startsWith: 'loaduser_',
      },
    },
    select: {
      id: true,
      email: true,
      username: true,
    },
  });

  // Sort numerically: loaduser_1, loaduser_2, ..., loaduser_3000
  users.sort((a, b) => {
    const numA = parseInt(a.username.replace('loaduser_', ''), 10);
    const numB = parseInt(b.username.replace('loaduser_', ''), 10);
    return numA - numB;
  });

  console.log(`Found ${users.length} load test users in PostgreSQL.`);

  const tokens = users.map((u) => {
    return jwt.sign(
      {
        sub: u.id,
        email: u.email,
        username: u.username,
      },
      JWT_SECRET,
      { expiresIn: '7d' },
    );
  });

  const outputPath = path.resolve(__dirname, '../../load-tokens.json');
  fs.writeFileSync(outputPath, JSON.stringify(tokens, null, 2));

  console.log(`Successfully generated and wrote ${tokens.length} tokens to ${outputPath}!`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
