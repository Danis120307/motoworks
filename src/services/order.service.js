import { prisma } from '../config/prisma.js';
import { startOfDay, endOfDay, toYmd } from '../utils/dates.js';

export class OrderError extends Error {}

const LOCKED_STATUSES = ['dibayar', 'dibatalkan'];

const ALLOWED_TRANSITIONS = {
  menunggu: ['dikerjakan', 'dibatalkan'],
  dikerjakan: ['selesai', 'dibatalkan'],
  selesai: ['dibatalkan'],
};

async function recalcTotals(tx, orderId) {
  const items = await tx.serviceOrderItem.findMany({ where: { serviceOrderId: orderId } });
  const totalJasa = items
    .filter((i) => i.tipeItem === 'jasa')
    .reduce((acc, i) => acc + i.subtotal, 0);
  const totalSparepart = items
    .filter((i) => i.tipeItem === 'sparepart')
    .reduce((acc, i) => acc + i.subtotal, 0);

  await tx.serviceOrder.update({
    where: { id: orderId },
    data: { totalJasa, totalSparepart, totalKeseluruhan: totalJasa + totalSparepart },
  });
}

function assertQty(qty) {
  if (!Number.isInteger(qty) || qty < 1) throw new OrderError('Jumlah minimal 1.');
}

export async function createOrder({ bengkelId, customerId, userId, keluhan, mekanik, tanggalMasuk }) {
  const date = tanggalMasuk ?? new Date();
  const tenantId = Number(bengkelId);

  if (customerId) {
    const customer = await prisma.customer.findFirst({
      where: { id: Number(customerId), bengkelId: tenantId },
      select: { id: true },
    });
    if (!customer) throw new OrderError('Pelanggan tidak ditemukan.');
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const count = await tx.serviceOrder.count({
          where: {
            bengkelId: tenantId,
            tanggalMasuk: { gte: startOfDay(date), lte: endOfDay(date) },
          },
        });
        const nomorOrder = `ORD-${toYmd(date).replace(/-/g, '')}-${String(count + 1 + attempt).padStart(3, '0')}`;

        return tx.serviceOrder.create({
          data: {
            nomorOrder,
            bengkelId: tenantId,
            customerId: customerId ? Number(customerId) : null,
            userId,
            keluhan: keluhan || null,
            mekanik: mekanik || null,
            ...(tanggalMasuk ? { tanggalMasuk } : {}),
          },
        });
      });
    } catch (err) {
      if (err?.code === 'P2002' && attempt < 2) continue;
      throw err;
    }
  }

  throw new OrderError('Gagal membuat nomor order. Coba lagi.');
}

export async function addItem({ bengkelId, orderId, tipeItem, sparePartId, serviceTypeId, qty }) {
  const tenantId = Number(bengkelId);
  const orderKey = Number(orderId);
  assertQty(qty);

  return prisma.$transaction(async (tx) => {
    const order = await tx.serviceOrder.findFirst({ where: { id: orderKey, bengkelId: tenantId } });
    if (!order) throw new OrderError('Order tidak ditemukan.');
    if (LOCKED_STATUSES.includes(order.statusOrder)) {
      throw new OrderError(`Order berstatus "${order.statusOrder}" tidak dapat diubah.`);
    }

    if (tipeItem === 'sparepart') {
      const part = await tx.sparePart.findFirst({ where: { id: Number(sparePartId), bengkelId: tenantId } });
      if (!part) throw new OrderError('Sparepart tidak ditemukan.');
      if (part.stokSaatIni < qty) {
        throw new OrderError(`Stok ${part.nama} tidak cukup (tersedia ${part.stokSaatIni}).`);
      }

      const item = await tx.serviceOrderItem.create({
        data: {
          serviceOrderId: orderKey,
          tipeItem: 'sparepart',
          sparePartId: part.id,
          qty,
          hargaSatuan: part.hargaJual,
          subtotal: part.hargaJual * qty,
        },
      });

      await tx.sparePart.update({
        where: { id: part.id },
        data: { stokSaatIni: { decrement: qty } },
      });

      await tx.stockMovement.create({
        data: {
          bengkelId: tenantId,
          sparePartId: part.id,
          serviceOrderId: orderKey,
          tipe: 'keluar',
          jumlah: qty,
          keterangan: `Pemakaian order ${order.nomorOrder}`,
        },
      });

      await recalcTotals(tx, orderKey);
      return item;
    }

    if (tipeItem === 'jasa') {
      const service = await tx.serviceType.findFirst({
        where: { id: Number(serviceTypeId), bengkelId: tenantId },
      });
      if (!service) throw new OrderError('Jenis layanan tidak ditemukan.');

      const item = await tx.serviceOrderItem.create({
        data: {
          serviceOrderId: orderKey,
          tipeItem: 'jasa',
          serviceTypeId: service.id,
          qty,
          hargaSatuan: service.hargaJasa,
          subtotal: service.hargaJasa * qty,
        },
      });

      await recalcTotals(tx, orderKey);
      return item;
    }

    throw new OrderError('Tipe item tidak valid.');
  });
}

export async function removeItem({ bengkelId, orderId, itemId }) {
  const tenantId = Number(bengkelId);
  const orderKey = Number(orderId);

  return prisma.$transaction(async (tx) => {
    const order = await tx.serviceOrder.findFirst({ where: { id: orderKey, bengkelId: tenantId } });
    if (!order) throw new OrderError('Order tidak ditemukan.');
    if (LOCKED_STATUSES.includes(order.statusOrder)) {
      throw new OrderError(`Order berstatus "${order.statusOrder}" tidak dapat diubah.`);
    }

    const item = await tx.serviceOrderItem.findFirst({ where: { id: Number(itemId), serviceOrderId: orderKey } });
    if (!item) throw new OrderError('Item tidak ditemukan.');

    await tx.serviceOrderItem.delete({ where: { id: item.id } });

    if (item.tipeItem === 'sparepart' && item.sparePartId) {
      await tx.sparePart.update({
        where: { id: item.sparePartId },
        data: { stokSaatIni: { increment: item.qty } },
      });

      await tx.stockMovement.create({
        data: {
          bengkelId: tenantId,
          sparePartId: item.sparePartId,
          serviceOrderId: orderKey,
          tipe: 'masuk',
          jumlah: item.qty,
          keterangan: `Batal item order ${order.nomorOrder}`,
        },
      });
    }

    await recalcTotals(tx, orderKey);
  });
}

export async function updateStatus({ bengkelId, orderId, status }) {
  const tenantId = Number(bengkelId);
  const orderKey = Number(orderId);

  return prisma.$transaction(async (tx) => {
    const order = await tx.serviceOrder.findFirst({
      where: { id: orderKey, bengkelId: tenantId },
      include: { items: true },
    });
    if (!order) throw new OrderError('Order tidak ditemukan.');

    const allowed = ALLOWED_TRANSITIONS[order.statusOrder] ?? [];
    if (!allowed.includes(status)) {
      throw new OrderError(`Status tidak dapat diubah dari "${order.statusOrder}" ke "${status}".`);
    }

    if (status === 'dibatalkan') {
      for (const item of order.items) {
        if (item.tipeItem === 'sparepart' && item.sparePartId) {
          await tx.sparePart.update({
            where: { id: item.sparePartId },
            data: { stokSaatIni: { increment: item.qty } },
          });

          await tx.stockMovement.create({
            data: {
              bengkelId: tenantId,
              sparePartId: item.sparePartId,
              serviceOrderId: orderKey,
              tipe: 'masuk',
              jumlah: item.qty,
              keterangan: `Pembatalan order ${order.nomorOrder}`,
            },
          });
        }
      }
    }

    return tx.serviceOrder.update({ where: { id: orderKey }, data: { statusOrder: status } });
  });
}

export async function recordPayment({ bengkelId, orderId, jumlahBayar, metodeBayar }) {
  const tenantId = Number(bengkelId);
  const orderKey = Number(orderId);

  return prisma.$transaction(async (tx) => {
    const order = await tx.serviceOrder.findFirst({
      where: { id: orderKey, bengkelId: tenantId },
      include: { payments: true },
    });
    if (!order) throw new OrderError('Order tidak ditemukan.');
    if (order.statusOrder === 'dibatalkan') throw new OrderError('Order sudah dibatalkan.');
    if (order.statusOrder === 'dibayar') throw new OrderError('Order sudah dibayar lunas.');
    if (order.statusOrder === 'menunggu' || order.statusOrder === 'dikerjakan') {
      throw new OrderError('Selesaikan pekerjaan terlebih dahulu sebelum pembayaran.');
    }
    if (order.totalKeseluruhan <= 0) throw new OrderError('Order belum memiliki item.');

    const sudahBayar = order.payments.reduce((acc, p) => acc + p.jumlahBayar, 0);
    const sisa = order.totalKeseluruhan - sudahBayar;
    if (!Number.isInteger(jumlahBayar) || jumlahBayar < 1) throw new OrderError('Jumlah bayar minimal 1.');
    if (jumlahBayar > sisa) {
      throw new OrderError(`Jumlah bayar melebihi sisa tagihan (sisa ${sisa}).`);
    }

    const payment = await tx.payment.create({
      data: {
        bengkelId: tenantId,
        serviceOrderId: orderKey,
        jumlahBayar,
        metodeBayar: metodeBayar || 'Tunai',
      },
    });

    if (sudahBayar + jumlahBayar >= order.totalKeseluruhan) {
      await tx.serviceOrder.update({ where: { id: orderKey }, data: { statusOrder: 'dibayar' } });
    }

    return payment;
  });
}
