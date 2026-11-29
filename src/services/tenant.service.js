import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma.js';
import { DEFAULT_CATEGORIES, DEFAULT_SERVICE_TYPES } from '../utils/constants.js';

export class TenantError extends Error {}

export function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

export async function seedDefaultMasterData(tx, bengkelId) {
  await tx.category.createMany({
    data: DEFAULT_CATEGORIES.map((namaKategori) => ({ namaKategori, bengkelId })),
  });

  await tx.serviceType.createMany({
    data: DEFAULT_SERVICE_TYPES.map((s) => ({ ...s, bengkelId })),
  });
}

export async function createBengkelWithOwner({
  namaBengkel,
  alamat = null,
  telepon = null,
  footerNota = null,
  ownerNama,
  email,
  password,
}) {
  const normalizedEmail = normalizeEmail(email);

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new TenantError('Email sudah terdaftar.');
  }

  const passwordHash = await bcrypt.hash(password, 10);

  return prisma.$transaction(async (tx) => {
    const bengkel = await tx.bengkel.create({
      data: {
        nama: namaBengkel.trim(),
        alamat: alamat?.trim() || null,
        telepon: telepon?.trim() || null,
        footerNota: footerNota?.trim() || null,
      },
    });

    const user = await tx.user.create({
      data: {
        bengkelId: bengkel.id,
        nama: ownerNama.trim(),
        email: normalizedEmail,
        passwordHash,
        role: 'owner',
        aktif: true,
      },
    });

    await seedDefaultMasterData(tx, bengkel.id);

    return { bengkel, user };
  });
}
