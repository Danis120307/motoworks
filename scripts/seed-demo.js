import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { toYmd } from '../src/utils/dates.js';

// Data contoh untuk screenshot landing page / demo lokal.
// Tidak dijalankan otomatis oleh seed utama dan menolak jalan di production.
const prisma = new PrismaClient();
const bengkelId = 1;

const CUSTOMERS = [
  { nama: 'Budi Santoso', noHp: '0812-3344-5566', platMotor: 'B 1234 XYZ', modelMotor: 'Honda Vario 125' },
  { nama: 'Siti Rahayu', noHp: '0857-8899-1122', platMotor: 'B 5678 ABC', modelMotor: 'Honda Beat' },
  { nama: 'Agus Prasetyo', noHp: '0813-2211-3344', platMotor: 'B 9012 DEF', modelMotor: 'Yamaha NMAX' },
  { nama: 'Rina Wulandari', noHp: '0821-5566-7788', platMotor: 'B 3456 GHI', modelMotor: 'Honda Scoopy' },
  { nama: 'Joko Susilo', noHp: '0838-1122-9900', platMotor: 'B 7890 JKL', modelMotor: 'Yamaha Aerox 155' },
  { nama: 'Dewi Lestari', noHp: '0819-4455-6677', platMotor: 'B 2345 MNO', modelMotor: 'Honda PCX 160' },
];

// [hari lalu, pelanggan, layanan, sparepart, status, metode bayar, keluhan, mekanik]
const ORDERS = [
  [0, 0, 'Ganti Oli Mesin', [['OLI-YAM-01', 1], ['OLI-GAR-03', 1]], 'dibayar', 'Tunai', 'Ganti oli rutin, cek bunyi mesin.', 'Andri'],
  [0, 1, 'Servis CVT', [['VB-CVT-01', 1], ['ROL-CVT-01', 1]], 'dikerjakan', null, 'Motor bergetar saat tarikan awal.', 'Bayu'],
  [0, 2, 'Ganti Kampas Rem', [['KMP-DEP-01', 1]], 'dibayar', 'Tunai', 'Kampas rem depan sudah tipis.', 'Andri'],
  [0, 4, 'Servis Besar (Turun Mesin)', [['RNT-SSS-01', 1], ['KMP-BLK-02', 1]], 'dibayar', 'Transfer', 'Mesin berisik, minta dicek menyeluruh.', 'Andri'],
  [1, 3, 'Servis Ringan (Tune Up)', [['BUSI-NGK-01', 1], ['FLT-UD-01', 1]], 'dibayar', 'QRIS', 'Mesin terasa kurang responsif.', 'Bayu'],
  [1, 0, 'Servis Besar (Turun Mesin)', [['RNT-SSS-01', 1]], 'dibayar', 'QRIS', 'Rantai dan gear sudah aus.', 'Andri'],
  [2, 4, 'Ganti Ban', [['BAN-IRCI-01', 1], ['BAN-DAL-03', 1]], 'dibayar', 'Transfer', 'Ban belakang sudah botak.', 'Andri'],
  [3, 2, 'Servis CVT', [['VB-CVT-01', 1], ['ROL-CVT-01', 1]], 'dibayar', 'QRIS', 'Getaran di area CVT saat jalan pelan.', 'Bayu'],
  [4, 5, 'Servis Kelistrikan', [['AKI-GS-01', 1]], 'dibayar', 'Tunai', 'Motor sulit distarter pagi.', 'Bayu'],
  [5, 4, 'Ganti Ban', [['BAN-FDR-02', 1], ['BAN-DAL-03', 1]], 'dibayar', 'Tunai', 'Ban depan retak halus.', 'Andri'],
  [6, 0, 'Ganti Oli Mesin', [['OLI-MPX-02', 1]], 'dibayar', 'Tunai', 'Servis oli rutin 2.000 km.', 'Andri'],
  [7, 5, 'Servis Besar (Turun Mesin)', [['RNT-SSS-01', 1]], 'dibayar', 'Transfer', 'Mesin kasar dan tenaga turun.', 'Bayu'],
  [8, 1, 'Servis CVT', [['VB-CVT-01', 1]], 'dibayar', 'QRIS', 'Suara CVT kasar saat jalan pelan.', 'Bayu'],
  [9, 0, 'Servis CVT', [['VB-CVT-01', 1], ['ROL-CVT-01', 1]], 'dibayar', 'QRIS', 'Servis CVT berkala.', 'Andri'],
  [11, 2, 'Servis Besar (Turun Mesin)', [['RNT-SSS-01', 1], ['KMP-BLK-02', 1]], 'dibayar', 'Transfer', 'Mesin berisik, minta dicek menyeluruh.', 'Andri'],
  [13, 1, 'Ganti Ban', [['BAN-IRCI-01', 1], ['BAN-DAL-03', 1]], 'dibayar', 'Tunai', 'Ganti ban belakang.', 'Bayu'],
  [14, 3, 'Ganti Oli Mesin', [['OLI-SHL-04', 1]], 'dibayar', 'Tunai', 'Ganti oli sebelum mudik.', 'Bayu'],
  [16, 4, 'Servis Ringan (Tune Up)', [['BUSI-NGK-01', 1], ['FLT-UD-01', 1]], 'dibayar', 'QRIS', 'Tarikan berat dan idle naik turun.', 'Andri'],
  [17, 2, 'Servis Besar (Turun Mesin)', [['KMP-BLK-02', 1]], 'dibayar', 'Transfer', 'Rem belakang kurang pakem.', 'Andri'],
  [18, 5, 'Ganti Ban', [['BAN-FDR-02', 1]], 'dibayar', 'Transfer', 'Ban depan retak halus.', 'Bayu'],
  [20, 0, 'Ganti Kampas Rem', [['KMP-BLK-02', 1]], 'dibayar', 'Tunai', 'Rem belakang kurang pakem.', 'Andri'],
  [21, 3, 'Servis CVT', [['VB-CVT-01', 1]], 'dibayar', 'QRIS', 'Getaran di area CVT.', 'Bayu'],
  [22, 1, 'Servis CVT', [['ROL-CVT-01', 1], ['VB-CVT-01', 1]], 'dibayar', 'QRIS', 'Getaran di area CVT.', 'Bayu'],
  [24, 2, 'Servis Kelistrikan', [['LMP-LED-01', 1]], 'dibayar', 'Tunai', 'Lampu depan redup.', 'Andri'],
  [25, 4, 'Ganti Oli Mesin', [['OLI-YAM-01', 1]], 'dibayar', 'Tunai', 'Servis oli bulanan.', 'Andri'],
  [26, 3, 'Ganti Oli Mesin', [['OLI-YAM-01', 1]], 'dibayar', 'Tunai', 'Servis oli bulanan.', 'Bayu'],
  [28, 4, 'Servis Ringan (Tune Up)', [['FLT-UD-01', 1]], 'dibayar', 'QRIS', 'Bersihkan filter dan setel karburator.', 'Andri'],
  [30, 5, 'Ganti Ban', [['BAN-IRCI-01', 1], ['BAN-DAL-03', 1]], 'dibayar', 'Transfer', 'Ganti ban belakang.', 'Bayu'],
  [2, 1, 'Servis CVT', [], 'menunggu', null, 'Motor berbunyi saat digas.', 'Bayu'],
];

const EXPENSES = [
  [1, 'Belanja Sparepart', 'Restock oli, busi, dan filter', 850000],
  [3, 'Operasional', 'Sabun, lap, dan cairan pembersih', 175000],
  [5, 'Listrik & Air', 'Tagihan listrik bengkel', 420000],
  [7, 'Gaji', 'Gaji mekanik minggu pertama', 700000],
  [12, 'Transportasi', 'Ongkos kirim sparepart', 90000],
  [19, 'Lain-lain', 'Perbaikan kompresor', 300000],
];

const RESTOCK = [
  ['OLI-YAM-01', 12],
  ['OLI-MPX-02', 10],
  ['VB-CVT-01', 8],
  ['KMP-DEP-01', 8],
  ['BUSI-NGK-01', 10],
  ['RNT-SSS-01', 4],
  ['KMP-BLK-02', 6],
  ['ROL-CVT-01', 8],
  ['BAN-IRCI-01', 4],
  ['BAN-DAL-03', 6],
  ['BAN-FDR-02', 4],
];

function dateAgo(days, hour = 9) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 0, 0, 0);
  return d;
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('seed-demo tidak boleh dijalankan di production.');
  }

  const bengkel = await prisma.bengkel.findUnique({ where: { id: bengkelId } });
  if (!bengkel) throw new Error('Bengkel id 1 belum ada. Jalankan npm run db:seed dulu.');

  const owner = await prisma.user.findFirst({ where: { bengkelId, role: 'owner' } });
  if (!owner) throw new Error('Owner bengkel belum ada. Jalankan npm run db:seed dulu.');

  if ((await prisma.serviceOrder.count({ where: { bengkelId } })) > 0) {
    console.log('Data order sudah ada, seed demo dilewati.');
    return;
  }

  // Stok awal dari seed diberi tanggal lama supaya riwayat mutasi tidak terlihat
  // seperti semua stok baru masuk hari ini.
  await prisma.stockMovement.updateMany({
    where: { bengkelId, keterangan: 'Stok awal (seed)' },
    data: { tanggal: dateAgo(45, 8) },
  });

  const parts = await prisma.sparePart.findMany({ where: { bengkelId } });
  const partByKode = new Map(parts.map((p) => [p.kodeItem, p]));
  const layanan = await prisma.serviceType.findMany({ where: { bengkelId } });
  const layananByName = new Map(layanan.map((l) => [l.namaLayanan, l]));
  const supplier = await prisma.supplier.findFirst({ where: { bengkelId } });

  const customerIds = [];
  for (const c of CUSTOMERS) {
    const existing = await prisma.customer.findFirst({ where: { bengkelId, noHp: c.noHp } });
    const row = existing ?? (await prisma.customer.create({ data: { ...c, bengkelId } }));
    customerIds.push(row.id);
  }

  const stock = new Map(parts.map((p) => [p.id, p.stokSaatIni]));

  for (const [kode, jumlah] of RESTOCK) {
    const part = partByKode.get(kode);
    if (!part) continue;
    await prisma.sparePart.update({
      where: { id: part.id },
      data: { stokSaatIni: { increment: jumlah } },
    });
    await prisma.stockMovement.create({
      data: {
        bengkelId,
        sparePartId: part.id,
        supplierId: supplier?.id ?? null,
        tipe: 'masuk',
        jumlah,
        tanggal: dateAgo(2, 8),
        keterangan: 'Restock mingguan',
      },
    });
    stock.set(part.id, (stock.get(part.id) ?? 0) + jumlah);
  }

  const dayCounter = new Map();

  for (const [daysAgo, customerIndex, namaLayanan, spareparts, status, metode, keluhan, mekanik] of ORDERS) {
    const urutanHari = dayCounter.get(daysAgo) ?? 0;
    const tanggalMasuk = dateAgo(daysAgo, 9 + urutanHari);
    const ymd = toYmd(tanggalMasuk).replace(/-/g, '');
    const urutan = urutanHari + 1;
    dayCounter.set(daysAgo, urutan);

    const items = [];
    const service = layananByName.get(namaLayanan);
    if (service) {
      items.push({
        tipeItem: 'jasa',
        serviceTypeId: service.id,
        qty: 1,
        hargaSatuan: service.hargaJasa,
        subtotal: service.hargaJasa,
      });
    }

    for (const [kode, qty] of spareparts) {
      const part = partByKode.get(kode);
      if (!part) continue;
      const sisa = stock.get(part.id) ?? 0;
      if (sisa < qty) continue;
      stock.set(part.id, sisa - qty);
      items.push({
        tipeItem: 'sparepart',
        sparePartId: part.id,
        qty,
        hargaSatuan: part.hargaJual,
        subtotal: part.hargaJual * qty,
      });
    }

    const totalJasa = items.filter((i) => i.tipeItem === 'jasa').reduce((a, i) => a + i.subtotal, 0);
    const totalSparepart = items.filter((i) => i.tipeItem === 'sparepart').reduce((a, i) => a + i.subtotal, 0);
    const total = totalJasa + totalSparepart;

    const order = await prisma.serviceOrder.create({
      data: {
        bengkelId,
        nomorOrder: `ORD-${ymd}-${String(urutan).padStart(3, '0')}`,
        customerId: customerIds[customerIndex],
        userId: owner.id,
        tanggalMasuk,
        statusOrder: status,
        keluhan,
        mekanik,
        totalJasa,
        totalSparepart,
        totalKeseluruhan: total,
        items: { create: items },
      },
    });

    for (const item of items) {
      if (item.tipeItem !== 'sparepart') continue;
      await prisma.stockMovement.create({
        data: {
          bengkelId,
          sparePartId: item.sparePartId,
          serviceOrderId: order.id,
          tipe: 'keluar',
          jumlah: item.qty,
          tanggal: tanggalMasuk,
          keterangan: `Dipakai di ${order.nomorOrder}`,
        },
      });
    }

    if (status === 'dibayar') {
      await prisma.payment.create({
        data: {
          bengkelId,
          serviceOrderId: order.id,
          tanggalBayar: new Date(tanggalMasuk.getTime() + 2 * 60 * 60 * 1000),
          jumlahBayar: total,
          metodeBayar: metode,
        },
      });
    }
  }

  for (const [daysAgo, kategori, keterangan, jumlah] of EXPENSES) {
    await prisma.expense.create({
      data: { bengkelId, kategori, keterangan, jumlah, tanggal: dateAgo(daysAgo, 10) },
    });
  }

  for (const [id, sisa] of stock) {
    await prisma.sparePart.update({ where: { id }, data: { stokSaatIni: sisa } });
  }

  console.log(`Seed demo selesai: ${CUSTOMERS.length} pelanggan, ${ORDERS.length} order, ${EXPENSES.length} pengeluaran.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
