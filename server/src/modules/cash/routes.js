// Mục "Thu ngân": chốt ca thu ngân, tách riêng khỏi báo cáo ảnh
import { Router } from 'express';
import { q } from '../../core/db.js';
import { auth, isAdmin, isManager, canAccessBranch } from '../../core/auth.js';
import { ensureSessionsForDate, sessionState } from '../reports/sessions.js';
import { vnDateStr, vnAt } from '../../core/time.js';
import { closingDto, saveClosing, closingMissing, expectedCash } from './service.js';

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
  return { expected_cash: exp, cash_diff: exp == null || c.closing_cash == null ? null : c.closing_cash - exp };
};

// Các ca chốt trong ngày (kèm ca hôm qua còn đang nhận)
r.get('/', (req, res) => {
  const today = vnDateStr();
  const date = ymd(req.query.date) || today;
  if (date === today) ensureSessionsForDate(date);
  const params = [date];
  let where = 's.date = ?';
  if (date === today) {
    const y = vnDateStr(new Date(vnAt(today, '12:00').getTime() - 86400000));
    where = '(s.date = ? OR (s.date = ? AND s.closes_at > ?))';
    params.push(y, new Date().toISOString());
  }
  where += branchFilter(req, params);
  const rows = q.all(
    `SELECT s.code, s.date, s.slot_name, s.opens_at, s.deadline_at, s.closes_at, b.name AS branch_name,
       c.status, c.submitted_at, c.closing_cash, c.opening_cash, c.cash_sales, c.other_income, c.expenses, c.cash_moved,
       c.stock_match, u.name AS user_name
     FROM sessions s
     JOIN slots sl ON sl.id = s.slot_id AND sl.cash_close = 1
     JOIN branches b ON b.id = s.branch_id
     LEFT JOIN cash_closings c ON c.session_id = s.id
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
     JOIN sessions s ON s.id = c.session_id
     JOIN branches b ON b.id = s.branch_id
     LEFT JOIN users u ON u.id = c.user_id
     WHERE ${where} AND c.status != 'draft'
     ORDER BY s.opens_at DESC`,
    ...params,
  );
  res.json({ from, to, closings: rows.map((c) => ({ ...c, ...withMoney(c) })) });
});

function load(req, res) {
  const s = q.get(
    `SELECT s.*, b.name AS branch_name FROM sessions s
     JOIN slots sl ON sl.id = s.slot_id AND sl.cash_close = 1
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

const statusOf = (s) => q.get('SELECT status FROM cash_closings WHERE session_id = ?', s.id)?.status || 'draft';

/** Nhân viên: chỉ trong giờ của ca; quản lý: bất cứ lúc nào, miễn chưa xác nhận */
function canEdit(user, s) {
  const st = statusOf(s);
  if (isManager(user)) return st !== 'confirmed';
  if (st !== 'draft') return false;
  return ['dang_mo', 'tre'].includes(sessionState(s));
}

r.get('/:code', (req, res) => {
  const s = load(req, res);
  if (!s) return;
  const closing = closingDto(s);
  res.json({
    session: { ...s, state: sessionState(s) },
    closing,
    can_edit: canEdit(req.user, s),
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
  q.run(
    "UPDATE cash_closings SET status = 'submitted', submitted_at = ?, user_id = ? WHERE session_id = ? AND status != 'confirmed'",
    new Date().toISOString(), req.user.id, s.id,
  );
  res.json({ closing: closingDto(s) });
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
    q.run(
      "UPDATE cash_closings SET status = 'draft', confirmed_by = NULL, confirmed_at = NULL, stock_match = NULL, confirm_note = ? WHERE session_id = ?",
      note, s.id,
    );
    return res.json({ closing: closingDto(s) });
  }
  if (st !== 'submitted') return res.status(400).json({ error: 'Chỉ xác nhận được ca đã gửi' });
  if (typeof req.body?.stock_match !== 'boolean') return res.status(400).json({ error: 'Chọn đồ khô Khớp hoặc Không khớp' });
  if (!req.body.stock_match && !note) return res.status(400).json({ error: 'Ghi chú món bị lệch' });
  q.run(
    "UPDATE cash_closings SET status = 'confirmed', stock_match = ?, confirmed_by = ?, confirmed_at = ?, confirm_note = ? WHERE session_id = ?",
    req.body.stock_match ? 1 : 0, req.user.id, new Date().toISOString(), note, s.id,
  );
  res.json({ closing: closingDto(s) });
});

export default r;
