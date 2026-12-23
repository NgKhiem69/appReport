// Nhóm khung: quản lý nhập tên (vd "Pha chế") → tự tạo khung đầu/giữa/cuối ca cho mọi ca của chi nhánh, dùng chung hạng mục + ảnh mẫu
import { Router } from 'express';
import { q, tx } from '../../core/db.js';
import { requireManager, isAdmin, canAccessBranch } from '../../core/auth.js';
import { ensureSessionsForDate, syncSlotSessions } from '../reports/sessions.js';
import { vnDateStr } from '../../core/time.js';
import { branchShifts, createSlotGroup, updateSlotGroup, groupError, MOMENTS } from './shifts.js';
import { slotWithItems } from './slots.js';
import { CHECKLIST_TEMPLATES, getChecklist, setChecklist } from './checklists.js';

const r = Router();
const bad = (res, msg) => res.status(400).json({ error: msg });

function readBody(body, base = {}) {
  return {
    name: String(body.name ?? base.name ?? '').trim().slice(0, 60),
    role: body.role ?? base.role,
    moments: (Array.isArray(body.moments) ? body.moments : base.moments || []).filter((m) => MOMENTS.includes(m)),
  };
}

/** 1 nhóm: thông tin chung + các khung (giờ) + hạng mục dùng chung (lấy từ khung đầu tiên) */
function groupDto(key) {
  const slots = q.all('SELECT * FROM slots WHERE item_group = ? AND active = 1 ORDER BY id', key);
  if (!slots.length) return null;
  const first = slotWithItems(slots[0]);
  return {
    key,
    name: slots[0].group_name || slots[0].name,
    role: slots[0].role,
    moments: MOMENTS.filter((m) => slots.some((s) => s.moment === m)),
    branch_id: slots[0].branch_id,
    item_slot_id: slots[0].id, // dùng để thêm hạng mục (áp dụng cho cả nhóm)
    items: first.items,
    checklist: getChecklist(slots[0]),
    slots: slots.map((s) => ({
      id: s.id,
      name: s.name,
      start_time: s.start_time,
      deadline_min: s.deadline_min,
      late_min: s.late_min,
      moment: s.moment,
      shift: s.shift_no,
    })),
  };
}

function loadGroup(req, res) {
  const s = q.get('SELECT * FROM slots WHERE item_group = ? AND active = 1 LIMIT 1', req.params.key);
  if (!s || !canAccessBranch(req.user, s.branch_id)) {
    res.status(404).json({ error: 'Không có khung này' });
    return null;
  }
  return s;
}

function syncGroup(key) {
  const today = vnDateStr();
  for (const s of q.all('SELECT * FROM slots WHERE item_group = ?', key)) syncSlotSessions(s, today);
  ensureSessionsForDate(today);
}

r.get('/slot-groups', requireManager, (req, res) => {
  const branchId = isAdmin(req.user) ? Number(req.query.branch_id) || null : req.user.branch_id;
  const keys = q.all(
    `SELECT item_group, MIN(id) AS first FROM slots WHERE active = 1 AND item_group IS NOT NULL ${branchId ? 'AND branch_id = ?' : ''}
     GROUP BY item_group ORDER BY first`,
    ...(branchId ? [branchId] : []),
  );
  res.json({ groups: keys.map((k) => groupDto(k.item_group)).filter(Boolean), shifts: branchId ? branchShifts(branchId) : [] });
});

// Mẫu checklist có sẵn (nhà vệ sinh, pha chế, phục vụ)
r.get('/checklist-templates', requireManager, (req, res) =>
  res.json({ templates: Object.entries(CHECKLIST_TEMPLATES).map(([key, t]) => ({ key, ...t })) }),
);

// Checklist của nhóm khung: gửi cả danh sách (mảng chữ); mảng rỗng = bỏ checklist
r.put('/slot-groups/:key/checklist', requireManager, (req, res) => {
  const s = loadGroup(req, res);
  if (!s) return;
  if (!Array.isArray(req.body?.items)) return bad(res, 'Thiếu danh sách');
  res.json({ checklist: setChecklist(s, req.body.items) });
});

r.post('/slot-groups', requireManager, (req, res) => {
  const v = readBody(req.body || {});
  const branchId = isAdmin(req.user) ? Number(req.body?.branch_id) : req.user.branch_id;
  if (!branchId || !q.get('SELECT 1 FROM branches WHERE id = ?', branchId)) return bad(res, 'Chọn chi nhánh');
  const err = groupError(branchId, v);
  if (err) return bad(res, err);
  const key = tx(() => createSlotGroup(branchId, v, req.user.id));
  ensureSessionsForDate(vnDateStr());
  res.json({ group: groupDto(key) });
});

r.put('/slot-groups/:key', requireManager, (req, res) => {
  const s = loadGroup(req, res);
  if (!s) return;
  const current = groupDto(req.params.key);
  const v = readBody(req.body || {}, current);
  const err = groupError(s.branch_id, v, req.params.key);
  if (err) return bad(res, err);
  tx(() => updateSlotGroup(req.params.key, v, req.user.id));
  syncGroup(req.params.key);
  res.json({ group: groupDto(req.params.key) });
});

// Tắt cả nhóm (báo cáo cũ vẫn giữ)
r.delete('/slot-groups/:key', requireManager, (req, res) => {
  const s = loadGroup(req, res);
  if (!s) return;
  q.run('UPDATE slots SET active = 0 WHERE item_group = ?', req.params.key);
  syncGroup(req.params.key);
  res.json({ ok: true });
});

export default r;
