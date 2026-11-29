process.env.DATABASE_URL = 'file:./test.db';
process.env.JWT_SECRET = 'test-secret-key';
process.env.NODE_ENV = 'test';
// Test landing mengharapkan CTA pendaftaran terbuka.
process.env.ALLOW_REGISTRATION = 'true';

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

await prisma.bengkel.upsert({
  where: { id: 1 },
  update: {},
  create: { id: 1, nama: 'Bengkel Test', aktif: true },
});

await prisma.user.upsert({
  where: { email: 'owner@test.local' },
  update: { bengkelId: 1, role: 'owner', aktif: true },
  create: {
    bengkelId: 1,
    nama: 'Owner Test',
    email: 'owner@test.local',
    passwordHash: await bcrypt.hash('rahasia123', 10),
    role: 'owner',
    aktif: true,
  },
});

await prisma.$disconnect();
