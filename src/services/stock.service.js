import { prisma } from '../config/prisma.js';

export class StockError extends Error {}

async function findPart(tx, bengkelId, sparePartId) {
  return tx.sparePart.findFirst({ where: { id: Number(sparePartId), bengkelId: Number(bengkelId) } });
}

async function ensureStock(tx, bengkelId, sparePartId, qty) {
  const part = await findPart(tx, bengkelId, sparePartId);
  if (!part) throw new StockError('Sparepart tidak ditemukan.');
  if (part.stokSaatIni < qty) {
    throw new StockError(`Stok ${part.nama} tidak cukup (tersedia ${part.stokSaatIni}, diminta ${qty}).`);
  }
  return part;
}

export async function recordStockIn({ bengkelId, supplierId, tanggal, keterangan, items, catatPengeluaran }) {
  if (!items.length) throw new StockError('Minimal pilih satu sparepart.');
  const tenantId = Number(bengkelId);

  return prisma.$transaction(async (tx) => {
    if (supplierId) {
      const supplier = await tx.supplier.findFirst({
        where: { id: Number(supplierId), bengkelId: tenantId },
        select: { id: true },
      });
      if (!supplier) throw new StockError('Supplier tidak ditemukan.');
    }

    let total = 0;

    for (const item of items) {
      const qty = Number(item.qty);
      if (!Number.isInteger(qty) || qty < 1) throw new StockError('Jumlah minimal 1.');

      const part = await findPart(tx, tenantId, item.sparePartId);
      if (!part) throw new StockError('Sparepart tidak ditemukan.');

      const hargaBeli = item.hargaBeli !== null && item.hargaBeli !== undefined ? Number(item.hargaBeli) : part.hargaBeli;
      if (!Number.isInteger(hargaBeli) || hargaBeli < 0) throw new StockError('Harga beli tidak valid.');

      await tx.sparePart.update({
        where: { id: part.id },
        data: {
          stokSaatIni: { increment: qty },
          hargaBeli,
        },
      });

      await tx.stockMovement.create({
        data: {
          bengkelId: tenantId,
          sparePartId: part.id,
          supplierId: supplierId ? Number(supplierId) : null,
          tipe: 'masuk',
          jumlah: qty,
          tanggal,
          keterangan: keterangan || 'Pembelian dari supplier',
        },
      });

      total += qty * hargaBeli;
    }

    if (catatPengeluaran && total > 0) {
      await tx.expense.create({
        data: {
          bengkelId: tenantId,
          kategori: 'Belanja Sparepart',
          keterangan: keterangan || `Pembelian stok (${items.length} item)`,
          jumlah: total,
          tanggal,
        },
      });
    }

    return { total, count: items.length };
  });
}

export async function recordStockOut({ bengkelId, sparePartId, qty, tanggal, keterangan }) {
  const tenantId = Number(bengkelId);
  const amount = Number(qty);
  if (!Number.isInteger(amount) || amount < 1) throw new StockError('Jumlah minimal 1.');

  return prisma.$transaction(async (tx) => {
    const part = await ensureStock(tx, tenantId, sparePartId, amount);

    await tx.sparePart.update({
      where: { id: part.id },
      data: { stokSaatIni: { decrement: amount } },
    });

    return tx.stockMovement.create({
      data: {
        bengkelId: tenantId,
        sparePartId: part.id,
        tipe: 'keluar',
        jumlah: amount,
        tanggal,
        keterangan: keterangan || 'Pemakaian manual / penjualan langsung',
      },
    });
  });
}

export async function recordOpname({ bengkelId, tanggal, items }) {
  const tenantId = Number(bengkelId);

  return prisma.$transaction(async (tx) => {
    let changes = 0;

    for (const item of items) {
      const part = await findPart(tx, tenantId, item.sparePartId);
      if (!part) continue;

      const stokFisik = Number(item.stokFisik);
      if (!Number.isInteger(stokFisik) || stokFisik < 0) continue;

      const selisih = stokFisik - part.stokSaatIni;
      if (selisih === 0) continue;

      await tx.stockMovement.create({
        data: {
          bengkelId: tenantId,
          sparePartId: part.id,
          tipe: selisih > 0 ? 'masuk' : 'keluar',
          jumlah: Math.abs(selisih),
          tanggal,
          keterangan: `Stok opname (sistem ${part.stokSaatIni} → fisik ${stokFisik})`,
        },
      });

      await tx.sparePart.update({
        where: { id: part.id },
        data: { stokSaatIni: stokFisik },
      });

      changes += 1;
    }

    return changes;
  });
}

export async function kartuStok({ bengkelId, sparePartId, start, end }) {
  const tenantId = Number(bengkelId);
  const partKey = Number(sparePartId);

  const part = await prisma.sparePart.findFirst({
    where: { id: partKey, bengkelId: tenantId },
    include: { category: true },
  });
  if (!part) return null;

  const where = { sparePartId: partKey, bengkelId: tenantId };
  if (start || end) {
    where.tanggal = {};
    if (start) where.tanggal.gte = start;
    if (end) where.tanggal.lte = end;
  }

  const movements = await prisma.stockMovement.findMany({
    where,
    include: { supplier: true, serviceOrder: { select: { nomorOrder: true } } },
    orderBy: [{ tanggal: 'asc' }, { id: 'asc' }],
  });

  let saldoAwal = 0;
  if (start) {
    const before = await prisma.stockMovement.findMany({
      where: { sparePartId: partKey, bengkelId: tenantId, tanggal: { lt: start } },
      select: { tipe: true, jumlah: true },
    });
    saldoAwal = before.reduce((acc, m) => acc + (m.tipe === 'masuk' ? m.jumlah : -m.jumlah), 0);
  }

  let saldo = saldoAwal;
  const rows = movements.map((m) => {
    saldo += m.tipe === 'masuk' ? m.jumlah : -m.jumlah;
    return { ...m, saldo };
  });

  return { part, rows, saldoAwal, saldoAkhir: saldo };
}
