// API /api/zalo: đăng nhập Zalo bằng QR, chọn nhóm cho chi nhánh, gửi thử, gửi tin thủ công
import { Router } from 'express';
import { q } from '../../core/db.js';
import { auth, requireManager, requireAdmin, isAdmin, canAccessBranch } from '../../core/auth.js';
import { zaloStatus, startQrLogin, cancelQr, logout, listGroups } from './client.js';
import { buildOpenMessage, sendOpen, sendTest } from './notify.js';

const r = Router();
r.use(auth, requireManager);

const branchesFor = (u) =>
  isAdmin(u) ? q.all('SELECT * FROM branches ORDER BY name') : q.all('SELECT * FROM branches WHERE id = ?', u.branch_id ?? -1);

r.get('/status', (req, res) => {
  const branches = branchesFor(req.user);
  const ids = branches.map((b) => b.id);
  const logs = ids.length
    ? q.all(
        `SELECT l.*, s.slot_name, b.name AS branch_name FROM zalo_logs l
         LEFT JOIN sessions s ON s.id = l.session_id LEFT JOIN branches b ON b.id = l.branch_id
         WHERE l.branch_id IN (${ids.map(() => '?').join(',')}) ORDER BY l.id DESC LIMIT 50`,
        ...ids,
      )
    : [];
  const st = zaloStatus();
  res.json({
    zalo: isAdmin(req.user) ? st : { ...st, qrImage: null },
    can_login: isAdmin(req.user),
    branches: branches.map((b) => ({
      id: b.id,
      name: b.name,
      zalo_group_id: b.zalo_group_id,
      zalo_group_name: b.zalo_group_name,
      zalo_notify_open: !!b.zalo_notify_open,
      zalo_notify_remind: !!b.zalo_notify_remind,
      zalo_notify_result: !!b.zalo_notify_result,
      zalo_notify_cash: !!b.zalo_notify_cash,
      zalo_notify_stock: !!b.zalo_notify_stock,
    })),
    logs,
  });
});

// Đăng nhập / đăng xuất tài khoản bot: chỉ quản trị
r.post('/login', requireAdmin, (req, res) => {
  startQrLogin();
  res.json({ ok: true });
});
r.post('/cancel', requireAdmin, (req, res) => {
  cancelQr();
  res.json({ ok: true });
});
r.post('/logout', requireAdmin, (req, res) => {
  logout();
  res.json({ ok: true });
});

r.get('/groups', async (req, res) => {
  try {
    res.json({ groups: await listGroups(req.query.refresh === '1') });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

r.put('/branches/:id', (req, res) => {
  const id = Number(req.params.id);
  const b = q.get('SELECT * FROM branches WHERE id = ?', id);
  if (!b || !canAccessBranch(req.user, id)) return res.status(404).json({ error: 'Không có chi nhánh này' });
  const v = req.body || {};
  const flag = (k) => (v[k] === undefined ? b[k] : v[k] ? 1 : 0);
  q.run(
    `UPDATE branches SET zalo_group_id = ?, zalo_group_name = ?, zalo_notify_open = ?, zalo_notify_remind = ?, zalo_notify_result = ?, zalo_notify_cash = ?, zalo_notify_stock = ?
     WHERE id = ?`,
    v.group_id === undefined ? b.zalo_group_id : v.group_id || null,
    v.group_name === undefined ? b.zalo_group_name : v.group_name || null,
    flag('zalo_notify_open'), flag('zalo_notify_remind'), flag('zalo_notify_result'), flag('zalo_notify_cash'), flag('zalo_notify_stock'), id,
  );
  res.json({ ok: true });
});

r.post('/branches/:id/test', async (req, res) => {
  const id = Number(req.params.id);
  if (!canAccessBranch(req.user, id)) return res.status(404).json({ error: 'Không có chi nhánh này' });
  try {
    const ok = await sendTest(id);
    ok ? res.json({ ok }) : res.status(400).json({ error: 'Gửi thất bại, xem nhật ký bên dưới' });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

function loadSession(req, res) {
  const s = q.get(
    'SELECT s.*, b.name AS branch_name FROM sessions s JOIN branches b ON b.id = s.branch_id WHERE s.code = ?',
    req.params.code,
  );
  if (!s || !canAccessBranch(req.user, s.branch_id)) {
    res.status(404).json({ error: 'Không tìm thấy phiên' });
    return null;
  }
  return s;
}

// Xem trước tin Zalo của 1 phiên (không cần kết nối Zalo)
r.get('/sessions/:code/preview', async (req, res) => {
  const s = loadSession(req, res);
  if (!s) return;
  const m = await buildOpenMessage(s);
  res.json({ text: m.text, image: 'data:image/png;base64,' + m.image.data.toString('base64'), notified_at: s.notified_at });
});

// Gửi lại tin của 1 phiên vào nhóm
r.post('/sessions/:code/send', async (req, res) => {
  const s = loadSession(req, res);
  if (!s) return;
  try {
    const ok = await sendOpen(s, 'manual');
    ok ? res.json({ ok }) : res.status(400).json({ error: 'Gửi thất bại, xem nhật ký ở trang Kết nối Zalo' });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

export default r;
