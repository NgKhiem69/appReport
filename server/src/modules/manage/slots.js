// Khung báo cáo + hạng mục ảnh mẫu
import { Router } from 'express';
import { q, tx } from '../../core/db.js';
import { requireManager, isAdmin, canAccessBranch, STAFF_ROLES } from '../../core/auth.js';
import { upload, saveJpeg, fileUrl } from '../../core/images.js';
import { groupSlots, addGroupItem, updateGroupItem, deleteGroupItem } from './shared-items.js';
import { ensureSessionsForDate, syncSlotSessions } from '../reports/sessions.js';
import { isHHmm, vnDateStr } from '../../core/time.js';
import { createShiftSlots } from './shifts.js';

const r = Router();
const bad = (res, msg) => res.status(400).json({ error: msg });

// ---------- Khung báo cáo + hạng mục ----------
function slotWithItems(s) {
  const items = q.all('SELECT * FROM slot_items WHERE slot_id = ? ORDER BY position, id', s.id);
  return {
    ...s,
    // Số khung dùng chung hạng mục + ảnh mẫu với khung này (gồm chính nó)
    shared_count: s.item_group ? groupSlots(s).filter((g) => g.active).length : 1,
    items: items.map((i) => ({
      id: i.id,
      position: i.position,
      title: i.title,
      criteria: i.criteria,
      sample_url: fileUrl(i.sample_path),
      sample_owner: i.sample_owner_id ? q.get('SELECT name FROM users WHERE id = ?', i.sample_owner_id)?.name : null,
    })),
  };
}

function readSlotBody(body, base = {}) {
  const v = {
    name: String(body.name ?? base.name ?? '').trim(),
    role: body.role ?? base.role,
    start_time: body.start_time ?? base.start_time,
    deadline_min: Number(body.deadline_min ?? base.deadline_min ?? 15),
    late_min: Number(body.late_min ?? base.late_min ?? 60),
    weekdays: String(body.weekdays ?? base.weekdays ?? '0123456').replace(/[^0-6]/g, ''),
    active: body.active === undefined ? (base.active ?? 1) : body.active ? 1 : 0,
    cash_close: body.cash_close === undefined ? (base.cash_close ?? 0) : body.cash_close ? 1 : 0,
  };
  if (!v.name) return { error: 'Thiếu tên khung' };
  if (!STAFF_ROLES.includes(v.role)) return { error: 'Vai trò phụ trách không hợp lệ' };
  if (!isHHmm(v.start_time)) return { error: 'Giờ bắt đầu dạng HH:mm' };
  if (!(v.deadline_min >= 1 && v.deadline_min <= 720)) return { error: 'Hạn nộp 1–720 phút' };
  if (!(v.late_min >= 0 && v.late_min <= 720)) return { error: 'Thời gian nhận trễ 0–720 phút' };
  if (!v.weekdays) return { error: 'Chọn ít nhất 1 ngày trong tuần' };
  v.weekdays = [...new Set(v.weekdays)].sort().join('');
  return { v };
}

function loadSlot(req, res) {
  const s = q.get('SELECT * FROM slots WHERE id = ?', Number(req.params.id));
  if (!s || !canAccessBranch(req.user, s.branch_id)) {
    res.status(404).json({ error: 'Không có khung báo cáo này' });
    return null;
  }
  return s;
}

r.get('/slots', requireManager, (req, res) => {
  const branchId = isAdmin(req.user) ? Number(req.query.branch_id) || null : req.user.branch_id;
  const rows = branchId
    ? q.all('SELECT * FROM slots WHERE branch_id = ? AND active = 1 ORDER BY start_time, name', branchId)
    : q.all('SELECT * FROM slots WHERE active = 1 ORDER BY branch_id, start_time, name');
  res.json({ slots: rows.map(slotWithItems) });
});

r.post('/slots', requireManager, (req, res) => {
  const { v, error } = readSlotBody(req.body || {});
  if (error) return bad(res, error);
  const branchId = isAdmin(req.user) ? Number(req.body.branch_id) : req.user.branch_id;
  if (!branchId || !q.get('SELECT 1 FROM branches WHERE id = ?', branchId)) return bad(res, 'Chọn chi nhánh');
  const ins = q.run(
    `INSERT INTO slots (branch_id, name, role, start_time, deadline_min, late_min, weekdays, cash_close, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    branchId, v.name, v.role, v.start_time, v.deadline_min, v.late_min, v.weekdays, v.cash_close, req.user.id,
  );
  ensureSessionsForDate(vnDateStr());
  res.json({ slot: slotWithItems(q.get('SELECT * FROM slots WHERE id = ?', Number(ins.lastInsertRowid))) });
});

// Tạo nhanh 8 khung đầu/cuối ca (4 ca) cho 1 vai trò
r.post('/slots/generate', requireManager, (req, res) => {
  const role = req.body?.role;
  if (!['barista', 'server', 'cashier'].includes(role)) return bad(res, 'Vai trò không hợp lệ');
  const branchId = isAdmin(req.user) ? Number(req.body.branch_id) : req.user.branch_id;
  if (!branchId || !q.get('SELECT 1 FROM branches WHERE id = ?', branchId)) return bad(res, 'Chọn chi nhánh');
  const created = tx(() => createShiftSlots(branchId, role, req.user.id));
  ensureSessionsForDate(vnDateStr());
  res.json({ created });
});

r.put('/slots/:id', requireManager, (req, res) => {
  const s = loadSlot(req, res);
  if (!s) return;
  const { v, error } = readSlotBody(req.body || {}, s);
  if (error) return bad(res, error);
  q.run(
    'UPDATE slots SET name = ?, role = ?, start_time = ?, deadline_min = ?, late_min = ?, weekdays = ?, active = ?, cash_close = ? WHERE id = ?',
    v.name, v.role, v.start_time, v.deadline_min, v.late_min, v.weekdays, v.active, v.cash_close, s.id,
  );
  const updated = q.get('SELECT * FROM slots WHERE id = ?', s.id);
  const today = vnDateStr();
  syncSlotSessions(updated, today);
  ensureSessionsForDate(today);
  res.json({ slot: slotWithItems(updated) });
});

r.delete('/slots/:id', requireManager, (req, res) => {
  const s = loadSlot(req, res);
  if (!s) return;
  q.run('UPDATE slots SET active = 0 WHERE id = ?', s.id);
  syncSlotSessions({ ...s, active: 0 }, vnDateStr());
  res.json({ ok: true });
});

r.post('/slots/:id/items', requireManager, upload.single('sample'), async (req, res) => {
  const s = loadSlot(req, res);
  if (!s) return;
  const title = String(req.body?.title || '').trim();
  if (!title) return bad(res, 'Thiếu tên hạng mục');
  const rel = req.file ? await saveJpeg(req.file.buffer, `samples/u${req.user.id}`) : null;
  // Thêm vào cả nhóm khung dùng chung
  tx(() =>
    addGroupItem(s, {
      title,
      criteria: String(req.body?.criteria || '').trim() || null,
      sample_path: rel,
      sample_owner_id: rel ? req.user.id : null,
    }),
  );
  res.json({ slot: slotWithItems(s) });
});

function loadItem(req, res) {
  const it = q.get(
    'SELECT i.*, s.branch_id FROM slot_items i JOIN slots s ON s.id = i.slot_id WHERE i.id = ?',
    Number(req.params.id),
  );
  if (!it || !canAccessBranch(req.user, it.branch_id)) {
    res.status(404).json({ error: 'Không có hạng mục này' });
    return null;
  }
  return it;
}

r.put('/items/:id', requireManager, upload.single('sample'), async (req, res) => {
  const it = loadItem(req, res);
  if (!it) return;
  const title = String(req.body?.title ?? it.title).trim();
  if (!title) return bad(res, 'Thiếu tên hạng mục');
  const criteria = req.body?.criteria !== undefined ? String(req.body.criteria).trim() || null : it.criteria;
  const position = req.body?.position !== undefined ? Number(req.body.position) : it.position;
  let samplePath = it.sample_path;
  let owner = it.sample_owner_id;
  if (req.file) {
    samplePath = await saveJpeg(req.file.buffer, `samples/u${req.user.id}`);
    owner = req.user.id;
  }
  // Áp dụng cho cả nhóm khung dùng chung (1 ảnh mẫu cho cả đầu ca và cuối ca của 4 ca)
  tx(() => updateGroupItem(it, { title, criteria, position, sample_path: samplePath, sample_owner_id: owner }));
  res.json({ slot: slotWithItems(q.get('SELECT * FROM slots WHERE id = ?', it.slot_id)) });
});

r.delete('/items/:id', requireManager, (req, res) => {
  const it = loadItem(req, res);
  if (!it) return;
  tx(() => deleteGroupItem(it));
  res.json({ ok: true });
});

export default r;
