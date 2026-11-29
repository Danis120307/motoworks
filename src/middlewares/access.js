import { USER_ROLES } from '../utils/constants.js';

// Permission matrix untuk role dalam satu bengkel.
export const PERMISSIONS = {
  manageMaster: ['owner', 'admin'],
  manageStock: ['owner', 'admin'],
  manageCustomers: ['owner', 'admin', 'kasir'],
  manageOrders: ['owner', 'admin', 'kasir'],
  updateOrderStatus: ['owner', 'admin', 'kasir', 'mekanik'],
  recordPayment: ['owner', 'admin', 'kasir'],
  manageExpenses: ['owner', 'admin', 'kasir'],
  viewReports: ['owner', 'admin', 'kasir'],
  manageSettings: ['owner', 'admin'],
  manageUsers: ['owner'],
};

export function isValidRole(role) {
  return USER_ROLES.includes(role);
}

export function can(role, permission) {
  return Boolean(role && PERMISSIONS[permission]?.includes(role));
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.redirect('/login');
    if (!roles.includes(req.user.role)) {
      return res.status(403).render('errors/403', {
        title: 'Akses Ditolak',
        active: null,
        message: 'Kamu tidak punya izin untuk melakukan aksi ini.',
      });
    }
    next();
  };
}

export function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user) return res.redirect('/login');
    if (!can(req.user.role, permission)) {
      return res.status(403).render('errors/403', {
        title: 'Akses Ditolak',
        active: null,
        message: 'Kamu tidak punya izin untuk melakukan aksi ini.',
      });
    }
    next();
  };
}
