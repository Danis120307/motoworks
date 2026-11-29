export const EXPENSE_CATEGORIES = [
  'Belanja Sparepart',
  'Operasional',
  'Gaji',
  'Listrik & Air',
  'Sewa',
  'Transportasi',
  'Lain-lain',
];

export const PAYMENT_METHODS = ['Tunai', 'Transfer', 'QRIS', 'Debit/Kredit'];

export const ORDER_STATUSES = ['menunggu', 'dikerjakan', 'selesai', 'dibayar', 'dibatalkan'];

export const USER_ROLES = ['owner', 'admin', 'kasir', 'mekanik'];

export const ROLE_LABELS = {
  owner: 'Owner',
  admin: 'Admin',
  kasir: 'Kasir',
  mekanik: 'Mekanik',
};

// Master data awal untuk bengkel baru (registrasi mandiri & seed).
export const DEFAULT_CATEGORIES = [
  'Oli & Pelumas',
  'Ban & Velg',
  'Kampas Rem',
  'Aki & Kelistrikan',
  'Mesin & CVT',
  'Rantai & Gear',
  'Filter & Busi',
  'Body & Aksesoris',
];

export const DEFAULT_SERVICE_TYPES = [
  { namaLayanan: 'Ganti Oli Mesin', hargaJasa: 15000 },
  { namaLayanan: 'Servis Ringan (Tune Up)', hargaJasa: 50000 },
  { namaLayanan: 'Servis CVT', hargaJasa: 75000 },
  { namaLayanan: 'Servis Besar (Turun Mesin)', hargaJasa: 350000 },
  { namaLayanan: 'Ganti Kampas Rem', hargaJasa: 25000 },
  { namaLayanan: 'Tambal Ban', hargaJasa: 15000 },
  { namaLayanan: 'Ganti Ban', hargaJasa: 30000 },
  { namaLayanan: 'Servis Kelistrikan', hargaJasa: 40000 },
  { namaLayanan: 'Cuci Motor', hargaJasa: 15000 },
  { namaLayanan: 'Pasang Aksesoris', hargaJasa: 20000 },
];
