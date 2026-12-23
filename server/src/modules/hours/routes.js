// Chấm công: quản lý ghi giờ làm mỗi ngày. Mức lương, tiền lương, trả lương chỉ quản trị thấy
import { Router } from 'express';
import { q, tx } from '../../core/db.js';
import { auth, isAdmin, requireAdmin, requireManager } from '../../core/auth.js';
import { Refuse, bookBranch, pastDay, cleanMonth, money, text, log, vnd } from '../../core/book.js';
import { branchShifts } from '../manage/shifts.js';
import { balances, fundOf } from '../money/funds.js';
import { addEntry } from '../money/entries.js';
import { PAY } from '../money/report.js';

const r = Router();
r.use(auth, requireManager);

const STAFF = "u.branch_id = ? AND NOT instr(',' || u.roles || ',', ',admin,')";

// ---------- 1 ngày ----------
r.get('/day', (req, res) => {
  const branchId = bookBranch(req);
  const date = pastDay(req.query.date);
  const rows = q.all(
    `SELECT u.id AS user_id, u.name, u.roles, w.hours, w.ot FROM users u
     LEFT JOIN work_hours w ON w.user_id = u.id AND w.branch_id = ? AND w.date = ?
     WHERE (${STAFF} AND u.active = 1) OR w.id IS NOT NULL ORDER BY u.name`,
    branchId, date, branchId,
  );
  res.json({ date, shifts: branchShifts(branchId).map((s) => ({ no: s.no, start: s.start, end: s.end })), rows: rows.map((x) => ({ ...x, roles: x.roles.split(','), hours: x.hours || 0, ot: x.ot || 0 })) });
});

const hoursOf = (v) => {
  const n = Math.round(Number(v || 0) * 100) / 100;
  if (!Number.isFinite(n) || n < 0 || n > 24) throw new Refuse('Số giờ từ 0 đến 24');
  return n;
};

r.put('/day', (req, res) => {
  const branchId = bookBranch(req);
  const date = pastDay(req.body?.date);
  const rows = (Array.isArray(req.body?.rows) ? req.body.rows : []).map((x) => {
    const u = q.get(`SELECT u.id, u.name FROM users u WHERE u.id = ? AND (${STAFF} OR EXISTS (SELECT 1 FROM work_hours w WHERE w.user_id = u.id AND w.branch_id = ? AND w.date = ?))`, Number(x.user_id) || 0, branchId, branchId, date);
    if (!u) throw new Refuse('Có người không thuộc chi nhánh này');
    const hours = hoursOf(x.hours);
    const ot = hoursOf(x.ot);
    if (hours + ot > 24) throw new Refuse(`${u.name}: tổng giờ quá 24`);
    return { ...u, hours, ot };
  });
  if (!rows.length) throw new Refuse('Chưa có giờ nào để lưu');
  tx(() => {
    for (const x of rows) {
      if (!x.hours && !x.ot) q.run('DELETE FROM work_hours WHERE branch_id = ? AND user_id = ? AND date = ?', branchId, x.id, date);
      else {
        // Giữ mức lương lúc chấm lần đầu, sửa giờ không làm đổi mức
        q.run(
          `INSERT INTO work_hours (branch_id, user_id, user_name, date, hours, ot, rate) VALUES (?, ?, ?, ?, ?, ?, (SELECT rate FROM pay_rates WHERE user_id = ?))
           ON CONFLICT (branch_id, user_id, date) DO UPDATE SET hours = excluded.hours, ot = excluded.ot`,
          branchId, x.id, x.name, date, x.hours, x.ot, x.id,
        );
      }
    }
    log(req.user, branchId, 'Chấm công', `${date.split('-').reverse().join('/')}: ${rows.filter((x) => x.hours || x.ot).length} người`);
  });
  res.json({ ok: true });
});

// ---------- 1 tháng: giờ của từng người, quản trị thấy thêm tiền ----------
r.get('/month', (req, res) => {
  const branchId = bookBranch(req);
  const month = cleanMonth(req.query.month);
  const worked = q.all(
    `SELECT w.user_id, MAX(w.user_name) AS name, COUNT(*) AS days, SUM(w.hours) AS hours, SUM(w.ot) AS ot, SUM(${PAY}) AS earned
     FROM work_hours w LEFT JOIN pay_rates p ON p.user_id = w.user_id WHERE w.branch_id = ? AND w.date LIKE ? GROUP BY COALESCE(w.user_id, w.user_name)`,
    branchId, month + '-%',
  );
  const people = q.all(`SELECT u.id AS user_id, u.name, p.rate FROM users u LEFT JOIN pay_rates p ON p.user_id = u.id WHERE ${STAFF} AND u.active = 1`, branchId);
  for (const w of worked) if (!people.some((p) => p.user_id === w.user_id && w.user_id)) people.push({ user_id: w.user_id, name: w.name, rate: q.get('SELECT rate FROM pay_rates WHERE user_id = ?', w.user_id)?.rate });
  const paid = q.all("SELECT user_id, user_name, SUM(amount) AS n FROM money_entries WHERE branch_id = ? AND kind = 'payroll' AND period = ? AND deleted_at IS NULL GROUP BY COALESCE(user_id, user_name)", branchId, month);
  const same = (p) => (x) => (p.user_id ? x.user_id === p.user_id : !x.user_id && (x.name || x.user_name) === p.name);

  const rows = people.map((p) => {
    const w = worked.find(same(p));
    const row = { user_id: p.user_id, name: p.name, days: w?.days || 0, hours: w?.hours || 0, ot: w?.ot || 0 };
    if (!isAdmin(req.user)) return row;
    const earned = Math.round(w?.earned || 0);
    const done = paid.find(same(p))?.n || 0;
    return { ...row, rate: p.rate ?? null, earned, paid: done, left: earned - done };
  }).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  res.json({ month, rows, ...(isAdmin(req.user) && { funds: balances(branchId).map(({ id, kind, balance }) => ({ id, kind, balance })) }) });
});

// ---------- Lương (quản trị) ----------
const personOf = (id) => {
  const u = q.get('SELECT id, name FROM users WHERE id = ?', Number(id) || 0);
  if (!u) throw new Refuse('Không tìm thấy nhân viên');
  return u;
};

// Mức mới áp dụng từ ngày `from`; các ngày trước giữ mức cũ
r.put('/rates/:id', requireAdmin, (req, res) => {
  const branchId = bookBranch(req);
  const u = personOf(req.params.id);
  const rate = money(req.body?.rate);
  const from = pastDay(req.body?.from);
  tx(() => {
    q.run('INSERT INTO pay_rates (user_id, rate) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET rate = excluded.rate', u.id, rate);
    q.run('UPDATE work_hours SET rate = ? WHERE user_id = ? AND (date >= ? OR rate IS NULL)', rate, u.id, from);
    log(req.user, branchId, 'Đặt mức lương', `${u.name}, ${vnd(rate)}/giờ`);
  });
  res.json({ ok: true });
});

r.post('/pay', requireAdmin, (req, res) => {
  const branchId = bookBranch(req);
  const b = req.body || {};
  const u = personOf(b.user_id);
  const month = cleanMonth(b.month);
  const amount = money(b.amount);
  const fund = fundOf(b.fund_id, branchId);
  const category = b.advance ? 'Tạm ứng' : 'Trả lương';
  const date = pastDay(b.date);
  tx(() => {
    addEntry({ branch_id: branchId, date, kind: 'payroll', category, amount, fund_id: fund.id, user_id: u.id, user_name: u.name, period: month, note: text(b.note) || null, created_by: req.user.id });
    log(req.user, branchId, category, `${u.name}, ${vnd(amount)}`);
  });
  res.json({ ok: true });
});

export default r;
