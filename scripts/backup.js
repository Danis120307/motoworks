import 'dotenv/config';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function sqliteEscapePath(value) {
  return value.replace(/\\/g, '/').replace(/'/g, "''");
}

async function main() {
  const target = path.resolve(
    process.argv[2] || path.join(os.tmpdir(), `motoworks-backup-${new Date().toISOString().slice(0, 10)}.db`),
  );

  if (fs.existsSync(target)) {
    throw new Error(`File sudah ada: ${target}`);
  }

  const parent = path.dirname(target);
  if (!fs.existsSync(parent)) fs.mkdirSync(parent, { recursive: true });

  await prisma.$executeRawUnsafe(`VACUUM INTO '${sqliteEscapePath(target)}'`);
  console.log(target);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
