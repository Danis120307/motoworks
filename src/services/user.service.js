import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma.js';
import { USER_ROLES } from '../utils/constants.js';
import { normalizeEmail } from './tenant.service.js';

export class UserError extends Error {}

function assertRole(role) {
  if (!USER_ROLES.includes(role)) throw new UserError('Role tidak valid.');
}

export async function listUsers(bengkelId) {
  return prisma.user.findMany({
    where: { bengkelId },
    select: {
      id: true,
      nama: true,
      email: true,
      role: true,
      aktif: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'asc' },
  });
}

export async function findUserInBengkel(bengkelId, id) {
  return prisma.user.findFirst({
    where: { id: Number(id), bengkelId },
    select: {
      id: true,
      nama: true,
      email: true,
      role: true,
      aktif: true,
      createdAt: true,
    },
  });
}

async function countActiveOwners(bengkelId, excludeId = null) {
  return prisma.user.count({
    where: {
      bengkelId,
      role: 'owner',
      aktif: true,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  });
}

export async function createUser({ bengkelId, nama, email, password, role }) {
  assertRole(role);
  const normalizedEmail = normalizeEmail(email);

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) throw new UserError('Email sudah terdaftar.');

  const passwordHash = await bcrypt.hash(password, 10);

  return prisma.user.create({
    data: {
      bengkelId,
      nama: nama.trim(),
      email: normalizedEmail,
      passwordHash,
      role,
      aktif: true,
    },
    select: { id: true, nama: true, email: true, role: true, aktif: true },
  });
}

export async function updateUser({ bengkelId, id, nama, role }) {
  assertRole(role);
  const user = await prisma.user.findFirst({ where: { id: Number(id), bengkelId } });
  if (!user) throw new UserError('Pengguna tidak ditemukan.');

  if (user.role === 'owner' && role !== 'owner') {
    const owners = await countActiveOwners(bengkelId, user.id);
    if (owners < 1) throw new UserError('Minimal harus ada satu owner aktif.');
  }

  return prisma.user.update({
    where: { id: user.id },
    data: { nama: nama.trim(), role },
    select: { id: true, nama: true, email: true, role: true, aktif: true },
  });
}

export async function setUserActive({ bengkelId, id, aktif, actorId }) {
  const user = await prisma.user.findFirst({ where: { id: Number(id), bengkelId } });
  if (!user) throw new UserError('Pengguna tidak ditemukan.');

  if (!aktif) {
    if (user.id === actorId) throw new UserError('Kamu tidak bisa menonaktifkan diri sendiri.');
    if (user.role === 'owner') {
      const owners = await countActiveOwners(bengkelId, user.id);
      if (owners < 1) throw new UserError('Minimal harus ada satu owner aktif.');
    }
  }

  return prisma.user.update({
    where: { id: user.id },
    data: { aktif },
    select: { id: true, nama: true, email: true, role: true, aktif: true },
  });
}

export async function resetPassword({ bengkelId, id, password }) {
  const user = await prisma.user.findFirst({ where: { id: Number(id), bengkelId } });
  if (!user) throw new UserError('Pengguna tidak ditemukan.');

  const passwordHash = await bcrypt.hash(password, 10);
  return prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
}
