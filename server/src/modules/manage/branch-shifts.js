// Ca làm của từng chi nhánh: có mấy ca, giờ vào ca / tan ca, giờ chụp ảnh đầu ca, giữa ca, cuối ca.
// Đổi ca thì mọi nhóm khung ảnh và ca chốt của thu ngân ở chi nhánh đó đổi theo từ hôm nay
import { Router } from 'express';
import { q, tx } from '../../core/db.js';
import { requireManager, canAccessBranch } from '../../core/auth.js';
import { isHHmm, vnDateStr } from '../../core/time.js';
import { ensureSessionsForDate, syncSlotSessions } from '../reports/sessions.js';
import { ensureCashShifts, syncCashShifts } from '../cash/shifts.js';
import { MOMENTS, MOMENT_VI, branchShifts, shiftLabel, toMin, updateSlotGroup } from './shifts.js';

const MAX_SHIFTS = 8;
const MAX_WINDOW = 180; // khung chụp dài nhất, phút

/** Số ca không dùng lại, để khung và phiếu chốt của ca đã xóa không lẫn sang ca mới */
const nextNo = (branchId) =>
  1 + Math.max(
    ...branchShifts(branchId).map((s) => s.no),
    q.get('SELECT MAX(shift_no) AS n FROM slots WHERE branch_id = ?', branchId).n ?? 0,
    q.get('SELECT MAX(shift_no) AS n FROM cash_shifts WHERE branch_id = ?', branchId).n ?? 0,
  );

/** Kiểm tra danh sách ca gửi lên → { shifts } hoặc { error } */
function cleanShifts(branchId, input) {
  if (!Array.isArray(input) || !input.length) return { error: 'Cần ít nhất 1 ca' };
  if (input.length > MAX_SHIFTS) return { error: `Tối đa ${MAX_SHIFTS} ca mỗi ngày` };
  const known = new Set(branchShifts(branchId).map((s) => s.no));
  const seen = new Set();
  let fresh = nextNo(branchId);
  const shifts = [];
  for (const x of input) {
    if (!isHHmm(x?.start) || !isHHmm(x?.end)) return { error: 'Nhập đủ giờ vào ca và tan ca' };
    const label = shiftLabel(x.start, x.end);
    if (seen.has(label)) return { error: `Có 2 ca cùng giờ ${label}` };
    seen.add(label);
    const s = { no: known.delete(x.no) ? x.no : fresh++, start: x.start, end: x.end };
    for (const m of MOMENTS) {
      const [from, to] = Array.isArray(x[m]) ? x[m] : [];
      if (!isHHmm(from) || !isHHmm(to)) return { error: `Ca ${label}: nhập đủ giờ chụp ${MOMENT_VI[m]}` };
      const min = (toMin(to) - toMin(from) + 1440) % 1440;
      if (!min || min > MAX_WINDOW) return { error: `Ca ${label}: giờ chụp ${MOMENT_VI[m]} phải dài từ 1 đến ${MAX_WINDOW} phút` };
      s[m] = [from, to];
    }
    shifts.push(s);
  }
  return { shifts: shifts.sort((a, b) => toMin(a.start) - toMin(b.start) || toMin(a.end) - toMin(b.end)) };
}

function saveShifts(branchId, shifts, userId) {
  const today = vnDateStr();
  const lastSlot = q.get('SELECT MAX(id) AS n FROM slots').n ?? 0;
  tx(() => {
    q.run('UPDATE branches SET shifts_json = ? WHERE id = ?', JSON.stringify(shifts), branchId);
    const groups = q.all('SELECT item_group AS k, MIN(group_name) AS name, MIN(role) AS role FROM slots WHERE branch_id = ? AND active = 1 AND item_group IS NOT NULL GROUP BY item_group', branchId);
    for (const g of groups) {
      const moments = q.all('SELECT DISTINCT moment FROM slots WHERE item_group = ? AND active = 1', g.k).map((x) => x.moment);
      updateSlotGroup(g.k, { name: g.name, role: g.role, moments }, userId);
    }
    for (const s of q.all('SELECT * FROM slots WHERE branch_id = ? AND item_group IS NOT NULL', branchId)) syncSlotSessions(s, today);
    ensureSessionsForDate(today);
    // Khung vừa thêm mà giờ chụp hôm nay đã qua thì không báo "quên"
    q.run('UPDATE sessions SET quiet = 1 WHERE branch_id = ? AND slot_id > ? AND closes_at < ?', branchId, lastSlot, new Date().toISOString());
    syncCashShifts(branchId, today);
    ensureCashShifts(today);
  });
}

const r = Router();
r.put('/branches/:id/shifts', requireManager, (req, res) => {
  const id = Number(req.params.id);
  if (!canAccessBranch(req.user, id) || !q.get('SELECT 1 FROM branches WHERE id = ?', id)) return res.status(404).json({ error: 'Không có chi nhánh này' });
  const { shifts, error } = cleanShifts(id, req.body?.shifts);
  if (error) return res.status(400).json({ error });
  saveShifts(id, shifts, req.user.id);
  res.json({ shifts: branchShifts(id) });
});

export default r;
