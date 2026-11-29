import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { requiredText, optionalText } from '../utils/validators.js';
import { getSettings, updateSettings } from '../services/settings.service.js';
import {
  listUsers,
  findUserInBengkel,
  createUser,
  updateUser,
  setUserActive,
  resetPassword,
  UserError,
} from '../services/user.service.js';
import { requirePermission } from '../middlewares/access.js';
import { USER_ROLES } from '../utils/constants.js';
import { toInt } from '../utils/parse.js';

const router = Router();

const profileSchema = z.object({
  namaBengkel: requiredText('Nama bengkel', { max: 100 }),
  alamat: optionalText({ max: 255 }),
  telepon: optionalText({ max: 30 }),
  footerNota: optionalText({ max: 255 }),
});

const userSchema = z.object({
  nama: requiredText('Nama', { max: 100 }),
  email: z.string().trim().toLowerCase().email('Email tidak valid').max(120),
  role: z.enum(USER_ROLES, { errorMap: () => ({ message: 'Role tidak valid' }) }),
  password: z.string().min(6, 'Password minimal 6 karakter').max(100),
});

const userUpdateSchema = z.object({
  nama: requiredText('Nama', { max: 100 }),
  role: z.enum(USER_ROLES, { errorMap: () => ({ message: 'Role tidak valid' }) }),
});

const passwordSchema = z.object({
  newPassword: z.string().min(6, 'Password baru minimal 6 karakter').max(100),
  confirmPassword: z.string(),
});

function renderSettings(res, { settings, errors = {}, values, status = 200 }) {
  return res.status(status).render('settings/index', {
    title: 'Pengaturan',
    active: 'settings',
    settings,
    errors,
    values: values ?? {
      namaBengkel: settings.nama,
      alamat: settings.alamat,
      telepon: settings.telepon,
      footerNota: settings.footerNota,
    },
  });
}

router.get('/settings', requirePermission('manageSettings'), async (req, res) => {
  const settings = await getSettings(req.bengkelId);
  renderSettings(res, { settings });
});

router.post('/settings', requirePermission('manageSettings'), async (req, res) => {
  const parsed = profileSchema.safeParse(req.body);
  const settings = await getSettings(req.bengkelId);

  if (!parsed.success) {
    return renderSettings(res, {
      status: 422,
      settings,
      errors: parsed.error.flatten().fieldErrors,
      values: req.body,
    });
  }

  await updateSettings(req.bengkelId, parsed.data);
  res.flash('success', 'Profil bengkel diperbarui.');
  res.redirect('/settings');
});

router.post('/settings/password', async (req, res) => {
  const settings = await getSettings(req.bengkelId);
  const { oldPassword = '', newPassword = '', confirmPassword = '' } = req.body;
  const errors = {};

  if (!oldPassword) errors.oldPassword = ['Password lama wajib diisi.'];
  if (newPassword.length < 6) errors.newPassword = ['Password baru minimal 6 karakter.'];
  if (newPassword !== confirmPassword) errors.confirmPassword = ['Konfirmasi password tidak sama.'];

  if (Object.keys(errors).length) {
    return renderSettings(res, {
      status: 422,
      settings,
      errors,
      values: {
        namaBengkel: settings.nama,
        alamat: settings.alamat,
        telepon: settings.telepon,
        footerNota: settings.footerNota,
      },
    });
  }

  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  const valid = user ? await bcrypt.compare(oldPassword, user.passwordHash) : false;

  if (!valid) {
    return renderSettings(res, {
      status: 422,
      settings,
      errors: { oldPassword: ['Password lama salah.'] },
      values: {
        namaBengkel: settings.nama,
        alamat: settings.alamat,
        telepon: settings.telepon,
        footerNota: settings.footerNota,
      },
    });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(newPassword, 10) },
  });

  res.flash('success', 'Password berhasil diperbarui.');
  res.redirect('/settings');
});

// ---- Manajemen pengguna (owner) ----

function renderUsers(res, { users, errors = {}, values = {}, status = 200, user = null, mode = 'list' }) {
  return res.status(status).render('settings/users', {
    title: 'Pengguna',
    active: 'settings',
    users,
    errors,
    values,
    user,
    currentUserId: res.locals.user?.id ?? null,
    mode,
    roles: USER_ROLES,
  });
}

router.get('/settings/users', requirePermission('manageUsers'), async (req, res) => {
  const users = await listUsers(req.bengkelId);
  renderUsers(res, { users });
});

router.get('/settings/users/new', requirePermission('manageUsers'), async (req, res) => {
  const users = await listUsers(req.bengkelId);
  renderUsers(res, { users, values: { role: 'kasir' }, mode: 'create' });
});

router.post('/settings/users', requirePermission('manageUsers'), async (req, res) => {
  const users = await listUsers(req.bengkelId);
  const parsed = userSchema.safeParse(req.body);

  if (!parsed.success) {
    return renderUsers(res, {
      status: 422,
      users,
      errors: parsed.error.flatten().fieldErrors,
      values: req.body,
      mode: 'create',
    });
  }

  try {
    await createUser({
      bengkelId: req.bengkelId,
      nama: parsed.data.nama,
      email: parsed.data.email,
      password: parsed.data.password,
      role: parsed.data.role,
    });
    res.flash('success', 'Pengguna ditambahkan.');
    res.redirect('/settings/users');
  } catch (err) {
    if (!(err instanceof UserError)) throw err;
    return renderUsers(res, {
      status: 422,
      users,
      errors: { email: [err.message] },
      values: req.body,
      mode: 'create',
    });
  }
});

router.get('/settings/users/:id/edit', requirePermission('manageUsers'), async (req, res) => {
  const id = toInt(req.params.id);
  const [users, user] = await Promise.all([listUsers(req.bengkelId), findUserInBengkel(req.bengkelId, id)]);

  if (!user) {
    return res.status(404).render('errors/404', { title: 'Pengguna tidak ditemukan', active: 'settings' });
  }

  renderUsers(res, { users, user, values: user, mode: 'edit' });
});

router.post('/settings/users/:id/update', requirePermission('manageUsers'), async (req, res) => {
  const id = toInt(req.params.id);
  const [users, user] = await Promise.all([listUsers(req.bengkelId), findUserInBengkel(req.bengkelId, id)]);

  if (!user) {
    return res.status(404).render('errors/404', { title: 'Pengguna tidak ditemukan', active: 'settings' });
  }

  const parsed = userUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return renderUsers(res, {
      status: 422,
      users,
      user,
      values: { ...user, ...req.body },
      errors: parsed.error.flatten().fieldErrors,
      mode: 'edit',
    });
  }

  try {
    await updateUser({
      bengkelId: req.bengkelId,
      id,
      nama: parsed.data.nama,
      role: parsed.data.role,
      actorId: req.user.id,
    });
    res.flash('success', 'Pengguna diperbarui.');
    res.redirect('/settings/users');
  } catch (err) {
    if (!(err instanceof UserError)) throw err;
    return renderUsers(res, {
      status: 422,
      users,
      user,
      values: { ...user, ...req.body },
      errors: { _form: [err.message] },
      mode: 'edit',
    });
  }
});

router.post('/settings/users/:id/toggle', requirePermission('manageUsers'), async (req, res) => {
  const id = toInt(req.params.id);
  const aktif = req.body.aktif === '1' || req.body.aktif === 'true';

  try {
    await setUserActive({ bengkelId: req.bengkelId, id, aktif, actorId: req.user.id });
    res.flash('success', aktif ? 'Pengguna diaktifkan.' : 'Pengguna dinonaktifkan.');
  } catch (err) {
    if (!(err instanceof UserError)) throw err;
    res.flash('error', err.message);
  }

  res.redirect('/settings/users');
});

router.post('/settings/users/:id/password', requirePermission('manageUsers'), async (req, res) => {
  const id = toInt(req.params.id);
  const users = await listUsers(req.bengkelId);
  const user = await findUserInBengkel(req.bengkelId, id);

  if (!user) {
    return res.status(404).render('errors/404', { title: 'Pengguna tidak ditemukan', active: 'settings' });
  }

  const parsed = passwordSchema.safeParse(req.body);
  const errors = {};
  if (!parsed.success) {
    Object.assign(errors, parsed.error.flatten().fieldErrors);
  } else if (parsed.data.newPassword !== parsed.data.confirmPassword) {
    errors.confirmPassword = ['Konfirmasi password tidak sama.'];
  }

  if (Object.keys(errors).length) {
    return renderUsers(res, {
      status: 422,
      users,
      user,
      values: { ...user, ...req.body },
      errors,
      mode: 'edit',
    });
  }

  await resetPassword({ bengkelId: req.bengkelId, id, password: parsed.data.newPassword });
  res.flash('success', 'Password direset.');
  res.redirect('/settings/users');
});

export default router;
