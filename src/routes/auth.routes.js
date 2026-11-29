import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import env from '../config/env.js';
import { requireGuest } from '../middlewares/auth.js';
import { COOKIE_OPTIONS } from '../middlewares/auth.js';
import { createBengkelWithOwner, normalizeEmail, TenantError } from '../services/tenant.service.js';
import { requiredText, optionalText } from '../utils/validators.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email wajib diisi'),
  password: z.string().min(1, 'Password wajib diisi'),
});

const registerSchema = z
  .object({
    namaBengkel: requiredText('Nama bengkel', { max: 100 }),
    nama: requiredText('Nama kamu', { max: 100 }),
    email: z.string().trim().toLowerCase().email('Email tidak valid').max(120),
    password: z.string().min(8, 'Password minimal 8 karakter').max(100),
    confirmPassword: z.string(),
    alamat: optionalText({ max: 255 }),
    telepon: optionalText({ max: 30 }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Konfirmasi password tidak sama.',
    path: ['confirmPassword'],
  });

router.get('/login', requireGuest, (req, res) => {
  res.render('auth/login', { title: 'Masuk', error: null, values: {} });
});

router.post('/login', loginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(422).render('auth/login', {
      title: 'Masuk',
      error: 'Email dan password wajib diisi.',
      values: req.body,
    });
  }

  const email = normalizeEmail(parsed.data.email);
  const user = await prisma.user.findUnique({
    where: { email },
    include: { bengkel: { select: { id: true, aktif: true, nama: true } } },
  });
  const valid = user ? await bcrypt.compare(parsed.data.password, user.passwordHash) : false;

  if (!valid || !user.aktif || !user.bengkel?.aktif) {
    return res.status(401).render('auth/login', {
      title: 'Masuk',
      error: 'Email atau password salah.',
      values: req.body,
    });
  }

  const token = jwt.sign({ id: user.id }, env.jwtSecret, { expiresIn: '7d' });

  res.cookie('token', token, {
    ...COOKIE_OPTIONS,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.redirect('/');
});

router.post('/logout', (req, res) => {
  res.clearCookie('token', COOKIE_OPTIONS);
  res.redirect('/login');
});

router.get('/register', requireGuest, (req, res) => {
  res.render('auth/register', {
    title: 'Daftar Bengkel',
    error: null,
    errors: {},
    values: {},
    disabled: !env.allowRegistration,
  });
});

router.post('/register', registerLimiter, requireGuest, async (req, res) => {
  if (!env.allowRegistration) {
    return res.status(403).render('auth/register', {
      title: 'Daftar Bengkel',
      error: 'Pendaftaran baru sedang ditutup.',
      errors: {},
      values: req.body,
      disabled: true,
    });
  }

  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).render('auth/register', {
      title: 'Daftar Bengkel',
      error: null,
      errors: parsed.error.flatten().fieldErrors,
      values: req.body,
      disabled: false,
    });
  }

  try {
    const { user } = await createBengkelWithOwner({
      namaBengkel: parsed.data.namaBengkel,
      alamat: parsed.data.alamat,
      telepon: parsed.data.telepon,
      ownerNama: parsed.data.nama,
      email: parsed.data.email,
      password: parsed.data.password,
    });

    const token = jwt.sign({ id: user.id }, env.jwtSecret, { expiresIn: '7d' });
    res.cookie('token', token, {
      ...COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.flash('success', `Bengkel ${parsed.data.namaBengkel} dibuat. Selamat datang!`);
    res.redirect('/');
  } catch (err) {
    if (!(err instanceof TenantError)) throw err;
    return res.status(422).render('auth/register', {
      title: 'Daftar Bengkel',
      error: null,
      errors: { email: [err.message] },
      values: req.body,
      disabled: false,
    });
  }
});

export default router;
