import jwt from 'jsonwebtoken';
import { JWT_SECRET } from './config.js';
import { q } from './db.js';
import { fileUrl } from './images.js';

export const ROLES = ['admin', 'manager', 'barista', 'server', 'cashier'];
export const STAFF_ROLES = ['barista', 'server', 'cashier'];

export function userDto(u) {
  const branch = u.branch_id ? q.get('SELECT name FROM branches WHERE id = ?', u.branch_id) : null;
  return {
    id: u.id,
    name: u.name,
    phone: u.phone,
    roles: String(u.roles || '').split(',').filter(Boolean),
    branch_id: u.branch_id,
    branch_name: branch?.name || null,
    active: !!u.active,
    email: u.email || null,
    avatar: fileUrl(u.avatar),
  };
}

export function signToken(u) {
  return jwt.sign({ uid: u.id }, JWT_SECRET, { expiresIn: '30d' });
}

export const isAdmin = (u) => u.roles.includes('admin');
export const isManager = (u) => isAdmin(u) || u.roles.includes('manager');
export const canAccessBranch = (u, branchId) => isAdmin(u) || u.branch_id === branchId;

export function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Chưa đăng nhập' });
  try {
    const { uid } = jwt.verify(token, JWT_SECRET);
    const u = q.get('SELECT * FROM users WHERE id = ? AND active = 1', uid);
    if (!u) throw new Error('inactive');
    req.user = userDto(u);
    next();
  } catch {
    res.status(401).json({ error: 'Phiên đăng nhập hết hạn' });
  }
}

export function requireManager(req, res, next) {
  if (!isManager(req.user)) return res.status(403).json({ error: 'Chỉ quản lý được thao tác' });
  next();
}

export function requireAdmin(req, res, next) {
  if (!isAdmin(req.user)) return res.status(403).json({ error: 'Chỉ quản trị được thao tác' });
  next();
}
