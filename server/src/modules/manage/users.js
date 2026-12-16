// Nhân viên: danh sách (kèm thống kê), thêm, sửa, đặt lại mật khẩu
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import sharp from 'sharp';
import { q } from '../../core/db.js';
import { upload, absPath, removeFile } from '../../core/images.js';
import { requireManager, isAdmin, isManager, canAccessBranch, userDto, ROLES } from '../../core/auth.js';
import { defaultPin } from './shifts.js';

const r = Router();
const bad = (res, msg) => res.status(400).json({ error: msg });

// ---------- Nhân viên ----------
/** Gmail / email liên hệ: trống → null; sai định dạng → lỗi */
function cleanEmail(v) {
  const e = String(v ?? '').trim().toLowerCase();
  if (!e) return { email: null };
  if (e.length > 120 || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(e)) return { error: 'Gmail không hợp lệ' };
  return { email: e };
}
function cleanRoles(user, roles) {
  const list = [...new Set((Array.isArray(roles) ? roles : []).filter((x) => ROLES.includes(x)))];
  if (!isAdmin(user)) return list.filter((x) => x !== 'admin');
  return list;
}

// Quản lý xem được toàn bộ nhân viên (mọi chi nhánh) kèm thống kê báo cáo 30 ngày
r.get('/users', requireManager, (req, res) => {
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const stats = Object.fromEntries(
    q
      .all(
        `SELECT user_id, COUNT(*) AS total,
           SUM(status = 'approved') AS approved, SUM(status = 'rejected') AS rejected,
           SUM(status = 'pending') AS pending, SUM(timeliness = 'tre') AS late, MAX(submitted_at) AS last_at
         FROM submissions WHERE submitted_at >= ? GROUP BY user_id`,
        since,
      )
      .map((s) => [s.user_id, s]),
  );
  const rows = q.all('SELECT * FROM users ORDER BY branch_id IS NULL, branch_id, name');
  res.json({
    users: rows.map((u) => {
      const s = stats[u.id] || {};
      return {
        ...userDto(u),
        created_at: u.created_at,
        zalo_linked: !!u.zalo_uid,
        can_edit: isAdmin(req.user) || (u.branch_id === req.user.branch_id && !u.roles.split(',').includes('admin')),
        stats: {
          total: s.total || 0,
          approved: s.approved || 0,
          rejected: s.rejected || 0,
          pending: s.pending || 0,
          late: s.late || 0,
          last_at: s.last_at || null,
        },
      };
    }),
  });
});

r.post('/users', requireManager, (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  const phone = String(b.phone || '').trim();
  const pin = String(b.pin || '') || defaultPin(phone);
  const roles = cleanRoles(req.user, b.roles);
  const branchId = isAdmin(req.user) ? (b.branch_id ? Number(b.branch_id) : null) : req.user.branch_id;
  if (!name || !/^0\d{8,10}$/.test(phone)) return bad(res, 'Cần họ tên và số điện thoại hợp lệ');
  if (!/^\d{4,6}$/.test(pin)) return bad(res, 'Mã PIN gồm 4–6 chữ số');
  if (!roles.length) return bad(res, 'Chọn ít nhất 1 vai trò');
  if (!roles.includes('admin') && !branchId) return bad(res, 'Chọn chi nhánh');
  if (q.get('SELECT 1 FROM users WHERE phone = ?', phone)) return bad(res, 'Số điện thoại đã có tài khoản');
  const em = cleanEmail(b.email);
  if (em.error) return bad(res, em.error);
  const ins = q.run(
    'INSERT INTO users (name, phone, pin_hash, roles, branch_id, email) VALUES (?, ?, ?, ?, ?, ?)',
    name, phone, bcrypt.hashSync(pin, 10), roles.join(','), branchId, em.email,
  );
  res.json({ user: userDto(q.get('SELECT * FROM users WHERE id = ?', Number(ins.lastInsertRowid))) });
});

r.put('/users/:id', requireManager, (req, res) => {
  const u = q.get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
  if (!u || !canAccessBranch(req.user, u.branch_id)) return res.status(404).json({ error: 'Không có nhân viên này' });
  if (!isAdmin(req.user) && u.roles.split(',').includes('admin')) return res.status(403).json({ error: 'Không được sửa quản trị' });
  const b = req.body || {};
  const name = String(b.name ?? u.name).trim();
  const phone = String(b.phone ?? u.phone).trim();
  const roles = b.roles ? cleanRoles(req.user, b.roles) : u.roles.split(',');
  const branchId = isAdmin(req.user) && b.branch_id !== undefined ? (b.branch_id ? Number(b.branch_id) : null) : u.branch_id;
  const active = b.active === undefined ? u.active : b.active ? 1 : 0;
  if (!name || !/^0\d{8,10}$/.test(phone)) return bad(res, 'Cần họ tên và số điện thoại hợp lệ');
  if (!roles.length) return bad(res, 'Chọn ít nhất 1 vai trò');
  if (q.get('SELECT 1 FROM users WHERE phone = ? AND id != ?', phone, u.id)) return bad(res, 'Số điện thoại đã có tài khoản');
  if (u.id === req.user.id && !active) return bad(res, 'Không thể tự khóa tài khoản của mình');
  const em = b.email === undefined ? { email: u.email } : cleanEmail(b.email);
  if (em.error) return bad(res, em.error);
  let pinHash = u.pin_hash;
  if (b.reset_pin) {
    pinHash = bcrypt.hashSync(defaultPin(phone), 10);
  } else if (b.pin) {
    if (!/^\d{4,6}$/.test(String(b.pin))) return bad(res, 'Mã PIN gồm 4–6 chữ số');
    pinHash = bcrypt.hashSync(String(b.pin), 10);
  }
  q.run(
    'UPDATE users SET name = ?, phone = ?, roles = ?, branch_id = ?, active = ?, pin_hash = ?, email = ? WHERE id = ?',
    name, phone, roles.join(','), branchId, active, pinHash, em.email, u.id,
  );
  res.json({ user: userDto(q.get('SELECT * FROM users WHERE id = ?', u.id)) });
});

// ---------- Ảnh đại diện: quản lý đổi cho nhân viên mình quản lý, ai cũng đổi được ảnh của chính mình ----------
function avatarTarget(req, res) {
  const u = q.get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
  const self = u && u.id === req.user.id;
  const ok =
    u && (self || isAdmin(req.user) || (isManager(req.user) && u.branch_id === req.user.branch_id && !u.roles.split(',').includes('admin')));
  if (!ok) return res.status(404).json({ error: 'Không có nhân viên này' }), null;
  return u;
}

r.post('/users/:id/avatar', upload.single('photo'), async (req, res) => {
  const u = avatarTarget(req, res);
  if (!u) return;
  if (!req.file) return bad(res, 'Chọn ảnh');
  const dir = absPath('avatars');
  fs.mkdirSync(dir, { recursive: true });
  const rel = 'avatars/' + u.id + '-' + crypto.randomBytes(6).toString('hex') + '.jpg';
  try {
    await sharp(req.file.buffer).rotate().resize(320, 320, { fit: 'cover' }).jpeg({ quality: 84 }).toFile(path.join(dir, path.basename(rel)));
  } catch {
    return bad(res, 'Không đọc được ảnh này');
  }
  removeFile(u.avatar);
  q.run('UPDATE users SET avatar = ? WHERE id = ?', rel, u.id);
  res.json({ user: userDto(q.get('SELECT * FROM users WHERE id = ?', u.id)) });
});

r.delete('/users/:id/avatar', (req, res) => {
  const u = avatarTarget(req, res);
  if (!u) return;
  removeFile(u.avatar);
  q.run('UPDATE users SET avatar = NULL WHERE id = ?', u.id);
  res.json({ user: userDto(q.get('SELECT * FROM users WHERE id = ?', u.id)) });
});

export default r;
