// Đăng nhập bằng JWT + phân quyền: auth (bắt buộc đăng nhập), requireManager, requireAdmin, canAccessBranch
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
    birthday: u.birthday || null,
    address: u.address || null,
    avatar: fileUrl(u.avatar),
  };
}

/** Gmail / email liên hệ: trống → null; sai định dạng → lỗi */
export function cleanEmail(v) {
  const e = String(v ?? '').trim().toLowerCase();
  if (!e) return { email: null };
  if (e.length > 120 || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(e)) return { error: 'Gmail không hợp lệ' };
  return { email: e };
}

/** Thông tin cá nhân cơ bản (họ tên, gmail, ngày sinh, địa chỉ) – trường nào không gửi thì giữ nguyên */
export function cleanProfile(b, u) {
  const name = String(b.name ?? u.name).trim().replace(/\s+/g, ' ');
  if (!name || name.length > 60) return { error: 'Họ tên 1–60 ký tự' };
  const em = b.email === undefined ? { email: u.email } : cleanEmail(b.email);
  if (em.error) return em;
  let birthday = b.birthday === undefined ? u.birthday : String(b.birthday || '').trim() || null;
  if (birthday) {
    const d = new Date(birthday + 'T00:00:00Z');
    const y = d.getUTCFullYear();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthday) || isNaN(d) || d.toISOString().slice(0, 10) !== birthday || y < 1940 || y > new Date().getFullYear() - 14) {
      return { error: 'Ngày sinh không hợp lệ' };
    }
  }
  const address = b.address === undefined ? u.address : String(b.address || '').trim().slice(0, 200) || null;
  return { name, email: em.email, birthday, address };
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
    const { uid, iat } = jwt.verify(token, JWT_SECRET);
    const u = q.get('SELECT * FROM users WHERE id = ? AND active = 1', uid);
    if (!u) throw new Error('inactive');
    // Tài khoản đã xóa có thể nhường số id cho người mới: phiên cấp trước ngày tạo tài khoản là của người cũ
    if (u.created_at && iat < Math.floor(new Date(u.created_at.replace(' ', 'T') + 'Z') / 1000)) throw new Error('old token');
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
