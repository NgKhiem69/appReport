// API /api/auth: đăng nhập, xem / sửa thông tin cá nhân, đổi mật khẩu
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { q } from '../../core/db.js';
import { auth, signToken, userDto, cleanProfile } from '../../core/auth.js';
import { booksFor } from '../../core/books.js';

const r = Router();

/** Người đang đăng nhập, kèm công tắc sổ để web biết ẩn trang nào */
const meDto = (user) => ({ ...user, books: booksFor(user) });

// Chặn dò PIN: tối đa 8 lần sai / 15 phút cho mỗi số điện thoại
const fails = new Map();
const WINDOW = 15 * 60 * 1000;
function tooMany(phone) {
  const f = fails.get(phone);
  return f && f.count >= 8 && Date.now() - f.first < WINDOW;
}
function addFail(phone) {
  const f = fails.get(phone);
  if (!f || Date.now() - f.first >= WINDOW) fails.set(phone, { count: 1, first: Date.now() });
  else f.count++;
}

r.post('/login', (req, res) => {
  const phone = String(req.body?.phone || '').trim();
  const pin = String(req.body?.pin || '');
  if (tooMany(phone)) return res.status(429).json({ error: 'Sai quá nhiều lần, thử lại sau 15 phút' });
  const u = q.get('SELECT * FROM users WHERE phone = ? AND active = 1', phone);
  if (!u || !bcrypt.compareSync(pin, u.pin_hash)) {
    addFail(phone);
    return res.status(400).json({ error: 'Sai số điện thoại hoặc mã PIN' });
  }
  fails.delete(phone);
  res.json({ token: signToken(u), user: meDto(userDto(u)) });
});

r.get('/me', auth, (req, res) => res.json({ user: meDto(req.user) }));

// Nhân viên tự sửa thông tin cá nhân cơ bản. Số điện thoại (tên đăng nhập), vai trò, chi nhánh do quản lý sửa.
r.put('/me', auth, (req, res) => {
  const u = q.get('SELECT * FROM users WHERE id = ?', req.user.id);
  const p = cleanProfile(req.body || {}, u);
  if (p.error) return res.status(400).json({ error: p.error });
  q.run('UPDATE users SET name = ?, email = ?, birthday = ?, address = ? WHERE id = ?', p.name, p.email, p.birthday, p.address, u.id);
  res.json({ user: meDto(userDto(q.get('SELECT * FROM users WHERE id = ?', u.id))) });
});

r.post('/pin', auth, (req, res) => {
  const current = String(req.body?.current || '');
  const next = String(req.body?.next || '');
  if (!/^\d{4,6}$/.test(next)) return res.status(400).json({ error: 'Mã PIN mới phải gồm 4–6 chữ số' });
  const u = q.get('SELECT * FROM users WHERE id = ?', req.user.id);
  if (!bcrypt.compareSync(current, u.pin_hash)) return res.status(400).json({ error: 'Mã PIN hiện tại không đúng' });
  q.run('UPDATE users SET pin_hash = ? WHERE id = ?', bcrypt.hashSync(next, 10), u.id);
  res.json({ ok: true });
});

export default r;
