import { describe, it, expect } from 'vitest';
import bcrypt from 'bcryptjs';
import { prisma, loginAgent, uid, TEST_BENGKEL_ID } from './helpers.js';

async function createSecondTenant() {
  const bengkel = await prisma.bengkel.create({
    data: { nama: `Bengkel B ${uid()}`, aktif: true },
  });

  const user = await prisma.user.create({
    data: {
      bengkelId: bengkel.id,
      nama: 'Owner B',
      email: `owner-b-${uid()}@test.local`,
      passwordHash: await bcrypt.hash('rahasia123', 10),
      role: 'owner',
      aktif: true,
    },
  });

  return { bengkel, user };
}

async function createStaff(role, bengkelId = TEST_BENGKEL_ID) {
  const email = `${role}-${uid()}@test.local`;
  const user = await prisma.user.create({
    data: {
      bengkelId,
      nama: `User ${role}`,
      email,
      passwordHash: await bcrypt.hash('rahasia123', 10),
      role,
      aktif: true,
    },
  });
  return { user, email };
}

describe('multi-tenant isolasi bengkel', () => {
  it('data bengkel lain tidak bisa dibuka atau diubah', async () => {
    const { bengkel, user } = await createSecondTenant();
    const agentA = await loginAgent();

    const partB = await prisma.sparePart.create({
      data: {
        bengkelId: bengkel.id,
        kodeItem: `B-${uid()}`.toUpperCase(),
        nama: 'Sparepart Rahasia B',
        stokSaatIni: 9,
      },
    });

    const orderB = await prisma.serviceOrder.create({
      data: {
        bengkelId: bengkel.id,
        nomorOrder: `ORD-B-${uid()}`,
        userId: user.id,
        statusOrder: 'selesai',
        totalKeseluruhan: 100000,
      },
    });

    await prisma.expense.create({
      data: { bengkelId: bengkel.id, kategori: 'Operasional', jumlah: 50000, keterangan: 'Rahasia B' },
    });

    expect((await agentA.get('/spareparts')).text).not.toContain('Sparepart Rahasia B');
    expect((await agentA.get(`/spareparts/${partB.id}/edit`)).status).toBe(404);
    expect((await agentA.get(`/orders/${orderB.id}`)).status).toBe(404);
    expect((await agentA.get('/expenses')).text).not.toContain('Rahasia B');
    expect((await agentA.get('/orders')).text).not.toContain(orderB.nomorOrder);
    expect((await agentA.get('/')).text).not.toContain('Sparepart Rahasia B');

    const update = await agentA
      .post(`/spareparts/${partB.id}/update`)
      .type('form')
      .send({ kodeItem: 'HACK', nama: 'Hack', hargaBeli: '1', hargaJual: '1', stokMinimum: '1' });
    expect(update.status).toBe(404);

    const addItem = await agentA
      .post(`/orders/${orderB.id}/items`)
      .type('form')
      .send({ tipeItem: 'jasa', serviceTypeId: '1', qty: '1' });
    expect(addItem.status).toBe(302);
    expect(await prisma.serviceOrderItem.count({ where: { serviceOrderId: orderB.id } })).toBe(0);

    const unchanged = await prisma.sparePart.findUnique({ where: { id: partB.id } });
    expect(unchanged.nama).toBe('Sparepart Rahasia B');
    expect(unchanged.kodeItem).not.toBe('HACK');

    const settings = await agentA.get('/settings');
    expect(settings.text).not.toContain(bengkel.nama);
    const usersPage = await agentA.get('/settings/users');
    expect(usersPage.status).toBe(200);
    expect(usersPage.text).not.toContain(user.email);
  });

  it('tiap bengkel boleh punya kode, kategori, dan nomor order yang sama', async () => {
    const { bengkel, user } = await createSecondTenant();
    const kode = `SAME-${uid()}`.toUpperCase();
    const namaKategori = `Kategori ${uid()}`;
    const nomorOrder = `ORD-SAME-${uid()}`;

    await prisma.category.createMany({
      data: [
        { bengkelId: TEST_BENGKEL_ID, namaKategori },
        { bengkelId: bengkel.id, namaKategori },
      ],
    });

    await prisma.sparePart.createMany({
      data: [
        { bengkelId: TEST_BENGKEL_ID, kodeItem: kode, nama: 'A' },
        { bengkelId: bengkel.id, kodeItem: kode, nama: 'B' },
      ],
    });

    const testOwner = await prisma.user.findFirst({ where: { email: 'owner@test.local' } });
    await prisma.serviceOrder.createMany({
      data: [
        { bengkelId: TEST_BENGKEL_ID, nomorOrder, userId: testOwner.id, statusOrder: 'menunggu' },
        { bengkelId: bengkel.id, nomorOrder, userId: user.id, statusOrder: 'menunggu' },
      ],
    });

    expect(await prisma.sparePart.count({ where: { kodeItem: kode } })).toBe(2);
    expect(await prisma.serviceOrder.count({ where: { nomorOrder } })).toBe(2);
  });

  it('laporan dan dashboard tidak bocor antar bengkel', async () => {
    const { bengkel, user } = await createSecondTenant();
    const agentA = await loginAgent();

    const orderB = await prisma.serviceOrder.create({
      data: {
        bengkelId: bengkel.id,
        nomorOrder: `ORD-B-${uid()}`,
        userId: user.id,
        statusOrder: 'dibayar',
        totalKeseluruhan: 999000,
      },
    });
    await prisma.payment.create({
      data: { bengkelId: bengkel.id, serviceOrderId: orderB.id, jumlahBayar: 999000, metodeBayar: 'Tunai' },
    });

    const report = await agentA.get('/reports/laba-rugi?period=tahunan');
    expect(report.status).toBe(200);
    expect(report.text).not.toContain('999.000');

    const dashboard = await agentA.get('/');
    expect(dashboard.status).toBe(200);
    expect(dashboard.text).not.toContain(orderB.nomorOrder);
  });
});

describe('multi-user role', () => {
  it('kasir tidak bisa mengatur master, stok, dan pengguna', async () => {
    const { email } = await createStaff('kasir');
    const agent = await loginAgent(email, 'rahasia123');

    expect((await agent.get('/settings')).status).toBe(403);
    expect((await agent.get('/settings/users')).status).toBe(403);
    expect(
      (await agent.post('/spareparts').type('form').send({ kodeItem: 'X', nama: 'X', hargaBeli: '1', hargaJual: '1', stokMinimum: '1', stokAwal: '0' })).status,
    ).toBe(403);
    expect((await agent.post('/stock/masuk').type('form').send({})).status).toBe(403);
    expect(
      (await agent.post('/settings/users').type('form').send({ nama: 'X', email: `x${uid()}@test.local`, role: 'kasir', password: 'rahasia123' })).status,
    ).toBe(403);

    // Kasir boleh akses order, pelanggan, pengeluaran, dan laporan.
    expect((await agent.get('/orders')).status).toBe(200);
    expect((await agent.get('/customers')).status).toBe(200);
    expect((await agent.get('/expenses')).status).toBe(200);
    expect((await agent.get('/reports/laba-rugi')).status).toBe(200);
  });

  it('mekanik hanya boleh order dan status, bukan keuangan/master', async () => {
    const { email } = await createStaff('mekanik');
    const agent = await loginAgent(email, 'rahasia123');

    expect((await agent.post('/orders').type('form').send({})).status).toBe(403);
    expect((await agent.get('/expenses')).status).toBe(403);
    expect((await agent.get('/reports/laba-rugi')).status).toBe(403);
    expect((await agent.post('/spareparts').type('form').send({})).status).toBe(403);
    expect((await agent.get('/orders')).status).toBe(200);
    expect((await agent.get('/stock')).status).toBe(200);
  });
});

describe('registrasi bengkel', () => {
  it('registrasi membuat bengkel, owner, dan master data awal', async () => {
    const email = `register-${uid()}@test.local`;
    const namaBengkel = `Bengkel Baru ${uid()}`;

    const res = await loginGuestRegister({
      namaBengkel,
      nama: 'Owner Baru',
      email,
      password: 'rahasia123',
      confirmPassword: 'rahasia123',
      alamat: 'Jl. Uji',
      telepon: '0811',
    });

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/');

    const bengkel = await prisma.bengkel.findFirst({ where: { nama: namaBengkel } });
    expect(bengkel).not.toBeNull();
    expect(bengkel.alamat).toBe('Jl. Uji');

    const owner = await prisma.user.findUnique({ where: { email } });
    expect(owner.role).toBe('owner');
    expect(owner.bengkelId).toBe(bengkel.id);

    expect(await prisma.category.count({ where: { bengkelId: bengkel.id } })).toBeGreaterThan(0);
    expect(await prisma.serviceType.count({ where: { bengkelId: bengkel.id } })).toBeGreaterThan(0);
  });

  it('menolak registrasi email yang sudah terdaftar', async () => {
    const email = `dupe-${uid()}@test.local`;
    const payload = {
      namaBengkel: `Bengkel ${uid()}`,
      nama: 'Owner',
      email,
      password: 'rahasia123',
      confirmPassword: 'rahasia123',
    };

    await loginGuestRegister(payload);
    const res = await loginGuestRegister(payload);
    expect(res.status).toBe(422);
  });
});

async function loginGuestRegister(payload) {
  const { request, app } = await import('./helpers.js');
  return request(app).post('/register').type('form').send(payload);
}
