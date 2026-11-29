import { can } from './access.js';
import { ROLE_LABELS } from '../utils/constants.js';

export function commonLocals(req, res, next) {
  res.locals.query = req.query;
  res.locals.currentPath = req.path;
  res.locals.appName = 'Motoworks';
  res.locals.roleLabels = ROLE_LABELS;

  const role = req.user?.role ?? null;
  res.locals.can = (permission) => can(role, permission);
  res.locals.roleLabel = (value) => ROLE_LABELS[value] ?? value;

  next();
}
