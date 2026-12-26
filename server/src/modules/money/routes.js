// Tài chính (chỉ quản trị): bán hàng, thu chi, 4 quỹ, công nợ, lãi lỗ, ngưỡng nhắc
import { Router } from 'express';
import { q, tx } from '../../core/db.js';
import { auth, requireAdmin } from '../../core/auth.js';
import { Refuse, bookBranch, ownRow, pastDay, dayRange, money, text, log, vnd } from '../../core/book.js';
import { addMove, replay } from '../stock/ledger.js';
import { vnDateStr } from '../../core/time.js';
import { balances, fundOf } from './funds.js';
import { addEntry, removeEntry } from './entries.js';
import { report, firstDay } from './report.js';
import { moneyAlerts, stockAlerts, settingsOf } from './alerts.js';
import debts, { debtsOf } from './debts.js';

const r = Router();
r.use(auth, requireAdmin);

const CHANNELS = ['tai_cho', 'mang_di', 'giao_hang'];
const KIND_VI = { sale: 'bán hàng', income: 'thu khác', expense: 'chi phí', purchase: 'nhập hàng', payroll: 'lương', debt_in: 'thu nợ', debt_out: 'trả nợ', transfer: 'chuyển quỹ' };

// ---------- Danh sách thu chi ----------
r.get('/entries', (req, res) => {
  const branchId = bookBranch(req);
  const [from, to] = dayRange(req.query);
  const items = q.all('SELECT s.entry_id, s.name, s.qty FROM sale_items s JOIN money_entries e ON e.id = s.entry_id WHERE e.branch_id = ? AND e.date BETWEEN ? AND ?', branchId, from, to);
  const byEntry = Map.groupBy(items, (i) => i.entry_id);
  const entries = q.all(
    `SELECT e.id, e.date, e.kind, e.category, e.amount, e.fee, e.fund_id, e.to_fund_id, e.user_name, e.period, e.channel, e.note, u.name AS by_name
     FROM money_entries e LEFT JOIN users u ON u.id = e.created_by
     WHERE e.branch_id = ? AND e.date BETWEEN ? AND ? AND e.deleted_at IS NULL ORDER BY e.date DESC, e.id DESC`,
    branchId, from, to,
  );
  res.json({ entries: entries.map((e) => ({ ...e, items: byEntry.get(e.id)?.map(({ name, qty }) => ({ name, qty })) || [] })) });
});

// ---------- Bán hàng: { items: [{ dish_id, qty }] } tự tính tiền và trừ kho, hoặc { amount } khi chỉ biết tổng tiền ----------
r.post('/sales', (req, res) => {
  const branchId = bookBranch(req);
  const b = req.body || {};
  const date = pastDay(b.date);
  const fund = fundOf(b.fund_id, branchId);
  const channel = CHANNELS.includes(b.channel) ? b.channel : 'tai_cho';
  const lines = (Array.isArray(b.items) ? b.items : []).map((x) => {
    const qty = Number(x.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 100000) throw new Refuse('Số phần không hợp lệ');
    const dish = ownRow('dishes', x.dish_id, branchId);
    if (!dish.active) throw new Refuse('Không tìm thấy, có thể đã bị xóa');
    return { dish, qty };
  });
  const amount = lines.length ? lines.reduce((s, x) => s + x.qty * x.dish.price, 0) : money(b.amount);
  tx(() => {
    const entryId = addEntry({ branch_id: branchId, date, kind: 'sale', amount, fund_id: fund.id, channel, note: text(b.note) || null, created_by: req.user.id });
    const touched = new Set();
    for (const { dish, qty } of lines) {
      const ins = q.run('INSERT INTO sale_items (entry_id, dish_id, name, category, qty, price, extra_cost) VALUES (?, ?, ?, ?, ?, ?, ?)', entryId, dish.id, dish.name, dish.category, qty, dish.price, dish.extra_cost);
      for (const p of q.all('SELECT ingredient_id, qty FROM dish_ingredients WHERE dish_id = ?', dish.id)) {
        addMove({ branch_id: branchId, ingredient_id: p.ingredient_id, date, kind: 'sale', qty: -p.qty * qty, entry_id: entryId, sale_item_id: Number(ins.lastInsertRowid), created_by: req.user.id });
        touched.add(p.ingredient_id);
      }
    }
    touched.forEach(replay);
    log(req.user, branchId, 'Ghi bán hàng', vnd(amount));
  });
  res.json({ ok: true, amount });
});

// ---------- Thu khác, chi phí ----------
function cleanEntry(b, branchId) {
  if (!['income', 'expense'].includes(b.kind)) throw new Refuse('Chọn thu hoặc chi');
  const category = text(b.category, 60);
  if (!category) throw new Refuse('Chọn loại');
  return { date: pastDay(b.date), kind: b.kind, category, amount: money(b.amount), fund_id: fundOf(b.fund_id, branchId).id, note: text(b.note) || null };
}
r.post('/entries', (req, res) => {
  const branchId = bookBranch(req);
  const e = cleanEntry(req.body || {}, branchId);
  tx(() => {
    addEntry({ ...e, branch_id: branchId, created_by: req.user.id });
    log(req.user, branchId, e.kind === 'income' ? 'Ghi thu' : 'Ghi chi', `${e.category}, ${vnd(e.amount)}`);
  });
  res.json({ ok: true });
});
r.put('/entries/:id', (req, res) => {
  const branchId = bookBranch(req);
  const old = ownRow('money_entries', req.params.id, branchId);
  if (old.deleted_at) throw new Refuse('Không tìm thấy, có thể đã bị xóa');
  if (!['income', 'expense'].includes(old.kind)) throw new Refuse('Khoản này không sửa được. Hãy xóa rồi ghi lại');
  const e = cleanEntry({ ...req.body, kind: old.kind }, branchId);
  tx(() => {
    q.run('UPDATE money_entries SET date = ?, category = ?, amount = ?, fund_id = ?, note = ? WHERE id = ?', e.date, e.category, e.amount, e.fund_id, e.note, old.id);
    log(req.user, branchId, 'Sửa khoản', `${old.category}, ${vnd(old.amount)} → ${e.category}, ${vnd(e.amount)}`);
  });
  res.json({ ok: true });
});
r.delete('/entries/:id', (req, res) => {
  const branchId = bookBranch(req);
  const e = ownRow('money_entries', req.params.id, branchId);
  tx(() => {
    removeEntry(e);
    log(req.user, branchId, 'Xóa khoản', `${KIND_VI[e.kind]}, ${vnd(e.amount)}, ${e.date.split('-').reverse().join('/')}`);
  });
  res.json({ ok: true });
});

// ---------- Quỹ ----------
r.get('/funds', (req, res) => res.json({ funds: balances(bookBranch(req)) }));

r.post('/transfers', (req, res) => {
  const branchId = bookBranch(req);
  const b = req.body || {};
  const from = fundOf(b.from_id, branchId);
  const to = fundOf(b.to_id, branchId);
  if (from.id === to.id) throw new Refuse('Chọn 2 quỹ khác nhau');
  const amount = money(b.amount);
  const fee = money(b.fee || 0, { zero: true });
  if (fee >= amount) throw new Refuse('Phí phải nhỏ hơn số tiền chuyển');
  const date = pastDay(b.date);
  tx(() => {
    addEntry({ branch_id: branchId, date, kind: 'transfer', amount, fee, fund_id: from.id, to_fund_id: to.id, note: text(b.note) || null, created_by: req.user.id });
    log(req.user, branchId, 'Chuyển quỹ', vnd(amount));
  });
  res.json({ ok: true });
});

// Sửa số dư cho khớp tiền thật. how = 'opening': sửa số dư ban đầu (nhập sai lúc đầu); 'diff': ghi phần lệch thành thu hoặc chi
r.post('/funds/:id/adjust', (req, res) => {
  const branchId = bookBranch(req);
  const id = fundOf(req.params.id, branchId).id;
  const f = balances(branchId).find((x) => x.id === id);
  const real = money(req.body?.balance, { zero: true });
  const diff = real - f.balance;
  if (!diff) return res.json({ ok: true, diff });
  tx(() => {
    if (req.body.how === 'diff') {
      addEntry({ branch_id: branchId, date: vnDateStr(), kind: diff > 0 ? 'income' : 'expense', category: 'Chênh lệch kiểm quỹ', amount: Math.abs(diff), fund_id: f.id, note: text(req.body.note) || null, created_by: req.user.id });
    } else q.run('UPDATE funds SET opening = opening + ? WHERE id = ?', diff, f.id);
    log(req.user, branchId, 'Sửa số dư quỹ', `${vnd(f.balance)} → ${vnd(real)}`);
  });
  res.json({ ok: true, diff });
});

// ---------- Lãi lỗ, ngưỡng nhắc, lịch sử ----------
r.get('/report', (req, res) => {
  const branchId = bookBranch(req);
  const days = req.query.all ? [firstDay(req.query.all === 'chung' ? null : branchId) || vnDateStr(), vnDateStr()] : dayRange(req.query, 5);
  res.json({
    ...report(branchId, ...days),
    funds: balances(branchId).map(({ kind, balance }) => ({ kind, balance })),
    payable: debtsOf(branchId).reduce((sum, d) => sum + (d.direction === 'payable' ? Math.max(0, d.left) : 0), 0),
    goal: settingsOf(branchId).revenue_goal,
    alerts: [...moneyAlerts(branchId, vnDateStr()), ...stockAlerts(branchId)],
  });
});

r.get('/settings', (req, res) => res.json({ settings: settingsOf(bookBranch(req)) }));
r.put('/settings', (req, res) => {
  const branchId = bookBranch(req);
  const b = req.body || {};
  const whole = (v, max) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0 || n > max) throw new Refuse('Số không hợp lệ');
    return n;
  };
  settingsOf(branchId);
  q.run(
    'UPDATE book_settings SET revenue_goal = ?, cogs_pct = ?, labor_pct = ?, low_cash = ?, expiry_days = ? WHERE branch_id = ?',
    money(b.revenue_goal || 0, { zero: true }), whole(b.cogs_pct, 100), whole(b.labor_pct, 100), money(b.low_cash || 0, { zero: true }), whole(b.expiry_days, 365), branchId,
  );
  res.json({ ok: true });
});

r.get('/log', (req, res) => res.json({ log: q.all('SELECT id, user_name, action, detail, created_at FROM book_log WHERE branch_id = ? ORDER BY id DESC LIMIT 100', bookBranch(req)) }));

r.use(debts);
export default r;
