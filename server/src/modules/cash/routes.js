// Mục "Thu ngân": chốt ca thu ngân, tách riêng khỏi báo cáo ảnh
import { Router } from 'express';
import { q } from '../../core/db.js';
import { auth, isAdmin, isManager, canAccessBranch } from '../../core/auth.js';
import { sessionState } from '../reports/sessions.js';
import { ensureCashShifts } from './shifts.js';
import { vnDateStr, vnAt } from '../../core/time.js';
import { closingDto, saveClosing, closingMissing, expectedCash, previewIssues } from './service.js';
import { mismatchOf } from './checks.js';
import { submitClosing, requestFix } from './workflow.js';
import { markHandled } from '../notifications/service.js';
import { createRequest, decideRequest, myRequest, pendingRequests } from './requests.js';
import path from 'node:path';
import { exportCashMonth, listCashExports } from './exports.js';
import { EXPORT_DIR, prevMonth } from '../stock/exports.js';

const r = Router();
r.use(auth);

const isCashier = (u) => isManager(u) || u.roles.includes('cashier');
r.use((req, res, next) => (isCashier(req.user) ? next() : res.status(403).json({ error: 'Chỉ thu ngân hoặc quản lý' })));

const ymd = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null);

function branchFilter(req, params) {
  if (isAdmin(req.user)) {
    if (req.query.branch_id) {
      params.push(Number(req.query.branch_id));
      return ' AND s.branch_id = ?';
    }
    return '';
  }
  params.push(req.user.branch_id ?? -1);
  return ' AND s.branch_id = ?';
}

const withMoney = (c) => {
  const exp = expectedCash(c);
  const issues = c.issues_json ? JSON.parse(c.issues_json) : null;
  return {
    expected_cash: exp,
    cash_diff: exp == null || c.closing_cash == null ? null : c.closing_cash - exp,
    mismatch: issues ? mismatchOf(issues) : null,
    issues_json: undefined,
  };
};

// Các ca chốt trong ngày (kèm ca hôm qua còn đang nhận)
r.get('/', (req, res) => {
  const today = vnDateStr();
  const date = ymd(req.query.date) || today;
  ensureCashShifts(date);
  const params = [date];
  let where = 's.date = ?';
  if (date === today) {
    const y = vnDateStr(new Date(vnAt(today, '12:00').getTime() - 86400000));
    ensureCashShifts(y);
    where = '(s.date = ? OR (s.date = ? AND s.closes_at > ?))';
    params.push(y, new Date().toISOString());
  }
  where += branchFilter(req, params);
  const rows = q.all(
    `SELECT s.code, s.date, s.slot_name, s.opens_at, s.deadline_at, s.closes_at, b.name AS branch_name,
       c.status, c.submitted_at, c.closing_cash, c.opening_cash, c.cash_sales, c.other_income, c.expenses, c.cash_moved,
       c.stock_match, c.issues_json, c.edit_count, c.fix_deadline, u.name AS user_name
     FROM cash_shifts s
     JOIN branches b ON b.id = s.branch_id
     LEFT JOIN cash_closings c ON c.shift_id = s.id
     LEFT JOIN users u ON u.id = c.user_id
     WHERE ${where}
     ORDER BY s.opens_at`,
    ...params,
  );
  res.json({
    date,
    shifts: rows.map((x) => ({ ...x, status: x.status || 'draft', state: sessionState(x), ...withMoney(x) })),
  });
});

// Lịch sử (quản lý / kế toán)
r.get('/history', (req, res) => {
  if (!isManager(req.user)) return res.status(403).json({ error: 'Chỉ quản lý' });
  const to = ymd(req.query.to) || vnDateStr();
  const from = ymd(req.query.from) || vnDateStr(new Date(Date.now() - 6 * 86400000));
  const params = [from, to];
  const where = 's.date BETWEEN ? AND ?' + branchFilter(req, params);
  const rows = q.all(
    `SELECT c.*, s.code, s.date, s.slot_name, s.opens_at, b.name AS branch_name, u.name AS user_name
     FROM cash_closings c
     JOIN cash_shifts s ON s.id = c.shift_id
     JOIN branches b ON b.id = s.branch_id
     LEFT JOIN users u ON u.id = c.user_id
     WHERE ${where} AND c.status != 'draft'
     ORDER BY s.opens_at DESC`,
    ...params,
  );
  res.json({ from, to, closings: rows.map((c) => ({ ...c, ...withMoney(c) })) });
});

// Quản lý: số phiếu đã gửi bị lệch, chờ xác nhận (hiện số đỏ trên menu)
r.get('/pending-count', (req, res) => {
  if (!isManager(req.user)) return res.json({ count: 0 });
  const params = [];
  const where = branchFilter(req, params);
  const rows = q.all(
    `SELECT c.issues_json FROM cash_closings c JOIN cash_shifts s ON s.id = c.shift_id WHERE c.status = 'submitted'${where}`,
    ...params,
  );
  res.json({ count: rows.filter((x) => x.issues_json && mismatchOf(JSON.parse(x.issues_json)) !== 'khop').length });
});

// Xem theo tháng (thu ngân + quản lý): mỗi ngày đã qua trong tháng có những ca nào, đã gửi chưa, khớp hay lệch
r.get('/month', (req, res) => {
  const today = vnDateStr();
  const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : today.slice(0, 7);
  if (month > today.slice(0, 7)) return res.status(400).json({ error: 'Chưa tới tháng này' });
  const params = [month, today];
  const where = 'substr(s.date, 1, 7) = ? AND s.date <= ?' + branchFilter(req, params);
  const rows = q.all(
    `SELECT s.code, s.date, s.shift_no, s.slot_name, s.closes_at, b.name AS branch_name,
       c.status, c.opening_cash, c.cash_sales, c.transfer, c.delivery_app, c.other_income, c.expenses, c.cash_moved,
       c.closing_cash, c.issues_json, c.edit_count, c.submitted_at, c.stock_match, c.note, c.confirm_note,
       u.name AS user_name, cu.name AS confirmer_name
     FROM cash_shifts s
     JOIN branches b ON b.id = s.branch_id
     LEFT JOIN cash_closings c ON c.shift_id = s.id
     LEFT JOIN users u ON u.id = c.user_id
     LEFT JOIN users cu ON cu.id = c.confirmed_by
     WHERE ${where}
     ORDER BY s.date DESC, b.name, s.shift_no`,
    ...params,
  );
  const now = new Date().toISOString();
  const days = [];
  for (const x of rows) {
    if (days.at(-1)?.date !== x.date) days.push({ date: x.date, cash_sales: 0, transfer: 0, delivery_app: 0, cash_diff: 0, shifts: [] });
    const d = days.at(-1);
    const sent = x.status && x.status !== 'draft';
    const money = sent ? withMoney(x) : { mismatch: null, cash_diff: null, expected_cash: null };
    if (sent) {
      for (const k of ['cash_sales', 'transfer', 'delivery_app']) d[k] += x[k] || 0;
      d.cash_diff += money.cash_diff || 0;
    }
    d.shifts.push({
      code: x.code, shift_no: x.shift_no, slot_name: x.slot_name, branch_name: x.branch_name,
      status: x.status || 'draft', user_name: x.user_name, edit_count: x.edit_count,
      closed: x.closes_at <= now, // hết giờ nhận phiếu (chưa gửi lúc này mới tính là thiếu)
      ...(sent
        ? {
            submitted_at: x.submitted_at, confirmer_name: x.confirmer_name, note: x.note, confirm_note: x.confirm_note,
            cash_sales: x.cash_sales, transfer: x.transfer, delivery_app: x.delivery_app, closing_cash: x.closing_cash, stock_match: x.stock_match,
          }
        : {}),
      ...money,
      issues_json: undefined,
    });
  }
  res.json({ month, days });
});

// ---- File Excel chốt ca theo tháng ----
r.get('/exports', (req, res) => {
  if (!isManager(req.user)) return res.status(403).json({ error: 'Chỉ quản lý' });
  res.json({ exports: listCashExports(isAdmin(req.user) ? null : req.user.branch_id ?? -1), next_month: prevMonth() });
});

r.get('/exports/:id/file', (req, res) => {
  if (!isManager(req.user)) return res.status(403).json({ error: 'Chỉ quản lý' });
  const e = q.get('SELECT * FROM cash_exports WHERE id = ?', Number(req.params.id));
  if (!e || !canAccessBranch(req.user, e.branch_id)) return res.status(404).json({ error: 'Không có file này' });
  res.download(path.join(EXPORT_DIR, e.file), e.file, (err) => err && !res.headersSent && res.status(404).json({ error: 'File đã bị xóa' }));
});

// Quản trị tổng hợp ngay 1 tháng đã qua (bình thường app tự làm sáng ngày 1)
r.post('/exports', async (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).json({ error: 'Chỉ quản trị' });
  const month = String(req.body?.month || '');
  if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ error: 'Chọn tháng' });
  if (month >= vnDateStr().slice(0, 7)) return res.status(400).json({ error: 'Chỉ tổng hợp tháng đã qua' });
  const ids = req.body?.branch_id ? [Number(req.body.branch_id)] : q.all('SELECT id FROM branches').map((b) => b.id);
  const made = [];
  for (const id of ids) {
    const e = await exportCashMonth(id, month);
    if (e) made.push(e);
  }
  if (!made.length) return res.status(400).json({ error: `Tháng ${month.split('-').reverse().join('/')} chưa có phiếu chốt ca nào đã gửi` });
  res.json({ made: made.length, exports: listCashExports(null) });
});

function load(req, res) {
  const s = q.get(
    `SELECT s.*, b.name AS branch_name FROM cash_shifts s
     JOIN branches b ON b.id = s.branch_id WHERE s.code = ?`,
    req.params.code,
  );
  if (!s) {
    res.status(404).json({ error: 'Không tìm thấy ca chốt' });
    return null;
  }
  if (!canAccessBranch(req.user, s.branch_id)) {
    res.status(403).json({ error: 'Bạn không thuộc chi nhánh này' });
    return null;
  }
  return s;
}

const statusOf = (s) => q.get('SELECT status FROM cash_closings WHERE shift_id = ?', s.id)?.status || 'draft';

/** Nhân viên: trong giờ của ca, hoặc trong hạn sửa quản lý cho; quản lý: bất cứ lúc nào, miễn chưa xác nhận */
function canEdit(user, s) {
  const c = q.get('SELECT status, fix_deadline FROM cash_closings WHERE shift_id = ?', s.id);
  const st = c?.status || 'draft';
  if (isManager(user)) return st !== 'confirmed';
  if (st !== 'draft') return false;
  if (c?.fix_deadline && new Date() < new Date(c.fix_deadline)) return true;
  return ['dang_mo', 'tre'].includes(sessionState(s));
}

r.get('/:code', (req, res) => {
  const s = load(req, res);
  if (!s) return;
  const closing = closingDto(s);
  const editable = canEdit(req.user, s);
  const row = q.get('SELECT id FROM cash_closings WHERE shift_id = ?', s.id);
  const manager = isManager(req.user);
  res.json({
    session: { ...s, state: sessionState(s) },
    closing,
    can_edit: editable,
    // Thu ngân: hết quyền sửa (đã gửi / đã xác nhận / hết giờ) → xin quản lý cho sửa
    can_ask_edit: !manager && !editable && sessionState(s) !== 'chua_mo',
    my_request: manager ? null : myRequest(row?.id, req.user.id),
    edit_requests: manager ? pendingRequests(row?.id) : [],
    can_confirm: isManager(req.user) && closing.status === 'submitted',
    can_reopen: isManager(req.user) && closing.status !== 'draft',
  });
});

r.put('/:code', (req, res) => {
  const s = load(req, res);
  if (!s) return;
  if (!canEdit(req.user, s)) return res.status(400).json({ error: 'Ca này không sửa được nữa (ngoài giờ hoặc đã gửi)' });
  try {
    const lockOpening = !isManager(req.user) && closingDto(s).has_previous;
    res.json({ closing: saveClosing(s, req.user, req.body, { lockOpening }) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Kiểm tra lỗi trên số đang nhập (chưa lưu), gọi liên tục khi thu ngân gõ
r.post('/:code/check', (req, res) => {
  const s = load(req, res);
  if (!s) return;
  try {
    res.json(previewIssues(s, req.body, { lockOpening: !isManager(req.user) && closingDto(s).has_previous }));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

r.post('/:code/submit', (req, res) => {
  const s = load(req, res);
  if (!s) return;
  if (!canEdit(req.user, s)) return res.status(400).json({ error: 'Ca này không gửi được nữa (ngoài giờ hoặc đã gửi)' });
  try {
    if (req.body?.money) saveClosing(s, req.user, req.body, { lockOpening: !isManager(req.user) && closingDto(s).has_previous });
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  const why = closingMissing(s);
  if (why) return res.status(400).json({ error: why });
  const c = closingDto(s);
  if (c.mismatch !== 'khop' && !String(c.note || '').trim()) {
    return res.status(400).json({ error: 'Phiếu còn lệch – ghi lý do vào ô ghi chú trước khi gửi (hoặc sửa lại số)' });
  }
  res.json({ closing: submitClosing({ ...s }, req.user) });
});

// Thu ngân xin sửa phiếu đã khóa
r.post('/:code/edit-request', (req, res) => {
  const s = load(req, res);
  if (!s) return;
  if (isManager(req.user)) return res.status(400).json({ error: 'Quản lý sửa trực tiếp được' });
  if (canEdit(req.user, s)) return res.status(400).json({ error: 'Phiếu này đang sửa được, không cần xin' });
  if (sessionState(s) === 'chua_mo') return res.status(400).json({ error: 'Ca chưa mở' });
  const reason = String(req.body?.reason || '').trim().slice(0, 300);
  if (!reason) return res.status(400).json({ error: 'Ghi lý do cần sửa' });
  try {
    res.json({ id: createRequest(s, req.user, reason) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Quản lý duyệt / từ chối đơn xin sửa
r.post('/edit-requests/:id', (req, res) => {
  if (!isManager(req.user)) return res.status(403).json({ error: 'Chỉ quản lý' });
  const er = q.get('SELECT * FROM cash_edit_requests WHERE id = ?', Number(req.params.id));
  const c = er && q.get('SELECT * FROM cash_closings WHERE id = ?', er.closing_id);
  if (!er || !canAccessBranch(req.user, c.branch_id)) return res.status(404).json({ error: 'Không có đơn này' });
  if (er.status !== 'pending') return res.status(400).json({ error: 'Đơn đã được xử lý' });
  const action = req.body?.action;
  if (!['approve', 'reject'].includes(action)) return res.status(400).json({ error: 'Chọn Duyệt hoặc Từ chối' });
  decideRequest(er, req.user, action === 'approve', String(req.body?.note || '').trim().slice(0, 300) || null, req.body?.hours);
  res.json({ ok: true });
});

// Quản lý / kế toán: xác nhận (kèm đồ khô khớp hay không) hoặc trả lại cho thu ngân sửa
r.post('/:code/confirm', (req, res) => {
  const s = load(req, res);
  if (!s) return;
  if (!isManager(req.user)) return res.status(403).json({ error: 'Chỉ quản lý' });
  const st = statusOf(s);
  const note = String(req.body?.note || '').trim().slice(0, 500) || null;
  if (req.body?.action === 'reopen') {
    if (st === 'draft') return res.status(400).json({ error: 'Ca này chưa gửi' });
    if (!note) return res.status(400).json({ error: 'Ghi rõ thu ngân cần sửa gì' });
    return res.json({ closing: requestFix(s, req.user, note, req.body?.hours) });
  }
  if (st !== 'submitted') return res.status(400).json({ error: 'Chỉ xác nhận được ca đã gửi' });
  if (typeof req.body?.stock_match !== 'boolean') return res.status(400).json({ error: 'Chọn đồ khô Khớp hoặc Không khớp' });
  if (!req.body.stock_match && !note) return res.status(400).json({ error: 'Ghi chú món bị lệch' });
  if (closingDto(s).mismatch !== 'khop' && !note) return res.status(400).json({ error: 'Phiếu bị lệch – ghi cách xử lý trước khi xác nhận' });
  q.run(
    "UPDATE cash_closings SET status = 'confirmed', stock_match = ?, confirmed_by = ?, confirmed_at = ?, confirm_note = ? WHERE shift_id = ?",
    req.body.stock_match ? 1 : 0, req.user.id, new Date().toISOString(), note, s.id,
  );
  markHandled('cash:' + q.get('SELECT id FROM cash_closings WHERE shift_id = ?', s.id).id);
  res.json({ closing: closingDto(s) });
});

export default r;
