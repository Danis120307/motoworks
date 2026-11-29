import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { prisma } from '../config/prisma.js';

export const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: env.nodeEnv === 'production',
  path: '/',
};

const USER_SELECT = {
  id: true,
  bengkelId: true,
  nama: true,
  email: true,
  role: true,
  aktif: true,
  bengkel: {
    select: { id: true, nama: true, aktif: true },
  },
};

export async function loadUser(req, res, next) {
  const token = req.cookies?.token;
  req.user = null;
  req.bengkelId = null;
  res.locals.user = null;
  res.locals.bengkel = null;

  if (token) {
    let payload = null;
    try {
      payload = jwt.verify(token, env.jwtSecret);
    } catch {
      payload = null;
      res.clearCookie('token', COOKIE_OPTIONS);
    }

    if (payload?.id) {
      const user = await prisma.user.findUnique({
        where: { id: Number(payload.id) },
        select: USER_SELECT,
      });

      if (user?.aktif && user.bengkel?.aktif) {
        req.user = {
          id: user.id,
          bengkelId: user.bengkelId,
          nama: user.nama,
          email: user.email,
          role: user.role,
          bengkelNama: user.bengkel.nama,
        };
        req.bengkelId = user.bengkelId;
        res.locals.user = req.user;
        res.locals.bengkel = user.bengkel;
      } else {
        res.clearCookie('token', COOKIE_OPTIONS);
      }
    }
  }

  next();
}

export function requireAuth(req, res, next) {
  if (!req.user || !req.bengkelId) return res.redirect('/login');
  next();
}

export function requireGuest(req, res, next) {
  if (req.user) return res.redirect('/');
  next();
}
