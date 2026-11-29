import { prisma } from '../config/prisma.js';

export async function getSettings(bengkelId) {
  return prisma.bengkel.findUnique({ where: { id: Number(bengkelId) } });
}

export async function updateSettings(bengkelId, data) {
  return prisma.bengkel.update({
    where: { id: Number(bengkelId) },
    data: {
      nama: data.namaBengkel ?? data.nama,
      alamat: data.alamat ?? null,
      telepon: data.telepon ?? null,
      footerNota: data.footerNota ?? null,
    },
  });
}
