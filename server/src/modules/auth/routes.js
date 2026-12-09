import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { q } from '../../core/db.js';
import { auth, signToken, userDto } from '../../core/auth.js';

const r = Router();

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
  res.json({ token: signToken(u), user: userDto(u) });
});

r.get('/me', auth, (req, res) => res.json({ user: req.user }));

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
