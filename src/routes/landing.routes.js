import { Router } from 'express';
import env from '../config/env.js';

const router = Router();

// Landing page untuk tamu. User yang sudah login diteruskan ke dashboard di "/".
router.get('/', (req, res, next) => {
  if (req.user) return next();

  res.render('landing/index', {
    registrationOpen: env.allowRegistration,
  });
});

export default router;
