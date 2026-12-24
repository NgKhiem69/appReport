// Công nợ: quán nợ nhà cung cấp (payable) hoặc người khác nợ quán (receivable). Đã trả bao nhiêu = cộng các khoản thu chi gắn với khoản nợ
import { Router } from 'express';
import { q, tx } from '../../core/db.js';
import { Refuse, bookBranch, ownRow, pastDay, anyDay, money, text, log, nowIso, vnd } from '../../core/book.js';
import { fundOf } from './funds.js';
import { addEntry } from './entries.js';

export function debtsOf(branchId) {
  return q.all(
    `SELECT d.*, COALESCE((SELECT SUM(amount) FROM money_entries e WHERE e.debt_id = d.id AND e.deleted_at IS NULL), 0) AS paid
     FROM debts d WHERE d.branch_id = ? ORDER BY d.due IS NULL, d.due, d.date DESC`,
    branchId,
  ).map((d) => ({ ...d, left: d.amount - d.paid }));
}
const debtOf = (id, branchId) => debtsOf(branchId).find((d) => d.id === ownRow('debts', id, branchId).id);

const r = Router();
r.get('/debts', (req, res) => res.json({ debts: debtsOf(bookBranch(req)) }));

r.post('/debts', (req, res) => {
  const branchId = bookBranch(req);
  const b = req.body || {};
  const partner = text(b.partner, 80);
  if (!partner) throw new Refuse('Nhập tên người nợ hoặc chủ nợ');
  if (!['payable', 'receivable'].includes(b.direction)) throw new Refuse('Chọn loại công nợ');
  const vals = [pastDay(b.date), b.direction, partner, text(b.note) || null, money(b.amount), anyDay(b.due)];
  tx(() => {
    q.run('INSERT INTO debts (branch_id, date, direction, partner, note, amount, due, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', branchId, ...vals, nowIso());
    log(req.user, branchId, 'Thêm công nợ', `${partner}, ${vnd(vals[4])}`);
  });
  res.json({ ok: true });
});

r.post('/debts/:id/pay', (req, res) => {
  const branchId = bookBranch(req);
  const d = debtOf(req.params.id, branchId);
  const amount = money(req.body?.amount);
  if (amount > d.left) throw new Refuse(`Chỉ còn ${vnd(d.left)}`);
  const fund = fundOf(req.body?.fund_id, branchId);
  const date = pastDay(req.body?.date);
  tx(() => {
    addEntry({ branch_id: branchId, date, kind: d.direction === 'payable' ? 'debt_out' : 'debt_in', amount, fund_id: fund.id, debt_id: d.id, note: [d.partner, d.note].filter(Boolean).join(', '), created_by: req.user.id });
    log(req.user, branchId, d.direction === 'payable' ? 'Trả nợ' : 'Thu nợ', `${d.partner}, ${vnd(amount)}`);
  });
  res.json({ ok: true });
});

r.delete('/debts/:id', (req, res) => {
  const branchId = bookBranch(req);
  const d = debtOf(req.params.id, branchId);
  if (d.from_purchase) throw new Refuse('Khoản nợ này từ lần nhập hàng. Xóa lần nhập ở Kho nguyên liệu');
  if (d.paid) throw new Refuse('Khoản nợ đã trả một phần. Xóa lần trả trước');
  tx(() => {
    q.run('UPDATE money_entries SET debt_id = NULL WHERE debt_id = ?', d.id);
    q.run('DELETE FROM debts WHERE id = ?', d.id);
    log(req.user, branchId, 'Xóa công nợ', `${d.partner}, ${vnd(d.amount)}`);
  });
  res.json({ ok: true });
});

export default r;
