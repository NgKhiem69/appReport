// Sổ tồn kho: nguyên liệu, nhập hàng, hủy hàng, kiểm kê, lịch sử. Nhân viên chỉ xem được số lượng còn lại
import { Router } from 'express';
import { q, tx } from '../../core/db.js';
import { auth, isManager, requireManager } from '../../core/auth.js';
import { Refuse, bookBranch, ownRow, pastDay, anyDay, dayRange, money, amountOf, text, log, nowIso, num, vnd } from '../../core/book.js';
import { vnDateStr } from '../../core/time.js';
import { fundsOf, fundOf } from '../money/funds.js';
import { addEntry, removeEntry } from '../money/entries.js';
import { addMove, removeMoves, replay } from './ledger.js';
import dishes from './dishes.js';

const r = Router();
r.use(auth);

r.get('/', (req, res) => {
  const branchId = bookBranch(req);
  const rows = q.all('SELECT * FROM ingredients WHERE branch_id = ? AND active = 1 ORDER BY name', branchId);
  if (!isManager(req.user)) {
    return res.json({ ingredients: rows.map((i) => ({ id: i.id, name: i.name, unit: i.unit, qty: i.qty, low: i.qty <= i.min_qty, expiry: i.expiry })) });
  }
  res.json({
    ingredients: rows.map(({ active, created_at, branch_id, ...i }) => ({ ...i, low: i.qty <= i.min_qty })),
    funds: fundsOf(branchId).map((f) => ({ id: f.id, kind: f.kind })), // quản lý chọn quỹ khi nhập hàng, không kèm số dư
  });
});

r.use(requireManager);

// ---------- Nguyên liệu ----------
function cleanIngredient(b, branchId, id = 0) {
  const name = text(b.name, 80);
  const unit = text(b.unit, 20);
  if (!name) throw new Refuse('Nhập tên nguyên liệu');
  if (!unit) throw new Refuse('Nhập đơn vị, vd g, ml, cái');
  if (q.get('SELECT 1 FROM ingredients WHERE branch_id = ? AND active = 1 AND lower(name) = lower(?) AND id != ?', branchId, name, id)) throw new Refuse('Đã có nguyên liệu tên này');
  const buyUnit = text(b.buy_unit, 20) || unit;
  return [name, unit, buyUnit, buyUnit === unit ? 1 : amountOf(b.per_buy), amountOf(b.min_qty || 0, { zero: true }), anyDay(b.expiry), text(b.supplier, 80) || null];
}

r.post('/ingredients', (req, res) => {
  const branchId = bookBranch(req);
  const b = req.body || {};
  const vals = cleanIngredient(b, branchId);
  const qty = amountOf(b.qty || 0, { zero: true });
  const cost = qty ? money(b.total || 0, { zero: true }) : 0;
  tx(() => {
    const ins = q.run('INSERT INTO ingredients (name, unit, buy_unit, per_buy, min_qty, expiry, supplier, branch_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', ...vals, branchId);
    const id = Number(ins.lastInsertRowid);
    if (qty) {
      addMove({ branch_id: branchId, ingredient_id: id, date: vnDateStr(), phase: 0, kind: 'open', counted: qty, qty, value: cost, created_by: req.user.id });
      replay(id);
    }
    log(req.user, branchId, 'Thêm nguyên liệu', `${vals[0]}: ${num(qty)} ${vals[1]}`);
  });
  res.json({ ok: true });
});
r.put('/ingredients/:id', (req, res) => {
  const branchId = bookBranch(req);
  const old = ownRow('ingredients', req.params.id, branchId);
  const vals = cleanIngredient(req.body || {}, branchId, old.id);
  if (vals[1] !== old.unit && q.get('SELECT 1 FROM ingredient_moves WHERE ingredient_id = ?', old.id)) throw new Refuse('Đã có số liệu nên không đổi được đơn vị đếm. Hãy tạo nguyên liệu mới');
  tx(() => {
    q.run('UPDATE ingredients SET name = ?, unit = ?, buy_unit = ?, per_buy = ?, min_qty = ?, expiry = ?, supplier = ? WHERE id = ?', ...vals, old.id);
    log(req.user, branchId, 'Sửa nguyên liệu', vals[0]);
  });
  res.json({ ok: true });
});
r.delete('/ingredients/:id', (req, res) => {
  const branchId = bookBranch(req);
  const i = ownRow('ingredients', req.params.id, branchId);
  const used = q.all('SELECT d.name FROM dish_ingredients x JOIN dishes d ON d.id = x.dish_id WHERE x.ingredient_id = ?', i.id).map((d) => d.name);
  if (used.length) throw new Refuse(`Đang có trong công thức: ${used.join(', ')}`);
  tx(() => {
    q.run('UPDATE ingredients SET active = 0 WHERE id = ?', i.id); // giữ lại để báo cáo cũ không đổi
    log(req.user, branchId, 'Xóa nguyên liệu', i.name);
  });
  res.json({ ok: true });
});

/** Ngày ghi sổ phải từ ngày khai tồn ban đầu trở đi, nếu không số khai ban đầu sẽ đè mất */
function moveDay(v, ing) {
  const day = pastDay(v);
  const open = q.get("SELECT date FROM ingredient_moves WHERE ingredient_id = ? AND kind = 'open'", ing.id)?.date;
  if (open && day < open) throw new Refuse(`${ing.name} chỉ được theo dõi từ ngày ${open.split('-').reverse().join('/')}`);
  return day;
}

// ---------- Nhập hàng: trả bằng quỹ, hoặc ghi nợ nhà cung cấp ----------
r.post('/purchases', (req, res) => {
  const branchId = bookBranch(req);
  const b = req.body || {};
  const ing = ownRow('ingredients', b.ingredient_id, branchId);
  const bought = amountOf(b.qty);
  const total = money(b.total);
  const date = moveDay(b.date, ing);
  const supplier = text(b.supplier, 80) || null;
  const expiry = anyDay(b.expiry) || ing.expiry;
  const what = `${ing.name}, ${num(bought)} ${ing.buy_unit}`;
  if (b.debt && !supplier) throw new Refuse('Ghi nợ thì cần tên nhà cung cấp');
  const fund = b.debt ? null : fundOf(b.fund_id, branchId);
  const due = b.debt ? anyDay(b.due) : null;
  tx(() => {
    const link = {};
    if (fund) {
      link.entry_id = addEntry({ branch_id: branchId, date, kind: 'purchase', amount: total, fund_id: fund.id, note: [what, supplier].filter(Boolean).join(', '), created_by: req.user.id });
    } else {
      const ins = q.run(
        "INSERT INTO debts (branch_id, date, direction, partner, note, amount, due, from_purchase, created_at) VALUES (?, ?, 'payable', ?, ?, ?, ?, 1, ?)",
        branchId, date, supplier, what, total, due, nowIso(),
      );
      link.debt_id = Number(ins.lastInsertRowid);
    }
    addMove({ branch_id: branchId, ingredient_id: ing.id, date, kind: 'in', qty: bought * ing.per_buy, value: total, note: text(b.note) || supplier, created_by: req.user.id, ...link });
    q.run('UPDATE ingredients SET expiry = ?, supplier = COALESCE(?, supplier) WHERE id = ?', expiry, supplier, ing.id);
    replay(ing.id);
    log(req.user, branchId, 'Nhập hàng', `${what}, ${vnd(total)}`);
  });
  res.json({ ok: true });
});

// ---------- Hủy hàng ----------
r.post('/waste', (req, res) => {
  const branchId = bookBranch(req);
  const b = req.body || {};
  const ing = ownRow('ingredients', b.ingredient_id, branchId);
  const qty = amountOf(b.qty);
  const date = moveDay(b.date, ing);
  tx(() => {
    addMove({ branch_id: branchId, ingredient_id: ing.id, date, kind: 'waste', qty: -qty, note: text(b.note) || null, created_by: req.user.id });
    replay(ing.id);
    log(req.user, branchId, 'Hủy hàng', `${ing.name}, ${num(qty)} ${ing.unit}`);
  });
  res.json({ ok: true });
});

// ---------- Kiểm kê: { date, morning, counts: [{ ingredient_id, qty }] }, chỉ gửi những món đã đếm ----------
r.post('/counts', (req, res) => {
  const branchId = bookBranch(req);
  const b = req.body || {};
  const rows = (Array.isArray(b.counts) ? b.counts : []).map((c) => {
    const ing = ownRow('ingredients', c.ingredient_id, branchId);
    return { ing, qty: amountOf(c.qty, { zero: true }), date: moveDay(b.date, ing) };
  });
  if (!rows.length) throw new Refuse('Nhập ít nhất 1 số đếm');
  const phase = b.morning ? 0 : 2;
  tx(() => {
    for (const { ing, qty, date } of rows) {
      q.run("DELETE FROM ingredient_moves WHERE ingredient_id = ? AND kind = 'count' AND date = ? AND phase = ?", ing.id, date, phase); // đếm lại thì thay số cũ
      addMove({ branch_id: branchId, ingredient_id: ing.id, date, phase, kind: 'count', counted: qty, created_by: req.user.id });
      replay(ing.id);
    }
    log(req.user, branchId, 'Kiểm kê', rows.map((x) => `${x.ing.name} ${num(x.qty)} ${x.ing.unit}`).join(', ').slice(0, 300));
  });
  res.json({ ok: true });
});

// ---------- Lịch sử ----------
r.get('/moves', (req, res) => {
  const branchId = bookBranch(req);
  const [from, to] = dayRange(req.query);
  res.json({
    moves: q.all(
      `SELECT m.id, m.date, m.phase, m.kind, m.qty, m.counted, m.value, m.note, i.name, i.unit, u.name AS by_name, (m.debt_id IS NOT NULL) AS on_debt
       FROM ingredient_moves m JOIN ingredients i ON i.id = m.ingredient_id LEFT JOIN users u ON u.id = m.created_by
       WHERE m.branch_id = ? AND m.date BETWEEN ? AND ? AND m.kind != 'sale' ORDER BY m.date DESC, m.id DESC LIMIT 500`,
      branchId, from, to,
    ),
  });
});

// Xóa 1 lần nhập / hủy / kiểm kê ghi nhầm. Đơn bán thì xóa ở Tài chính
r.delete('/moves/:id', (req, res) => {
  const branchId = bookBranch(req);
  const m = ownRow('ingredient_moves', req.params.id, branchId);
  if (m.kind === 'sale') throw new Refuse('Đơn bán thì xóa ở trang Tài chính');
  if (m.kind === 'open') throw new Refuse('Không xóa được tồn ban đầu. Hãy kiểm kê để sửa số');
  const ing = q.get('SELECT name, unit FROM ingredients WHERE id = ?', m.ingredient_id);
  tx(() => {
    if (m.entry_id) removeEntry(q.get('SELECT * FROM money_entries WHERE id = ?', m.entry_id));
    else {
      if (m.debt_id && q.get('SELECT 1 FROM money_entries WHERE debt_id = ? AND deleted_at IS NULL', m.debt_id)) throw new Refuse('Khoản nợ của lần nhập này đã trả một phần. Xóa lần trả trước');
      removeMoves('id', m.id);
      if (m.debt_id) {
        q.run('UPDATE money_entries SET debt_id = NULL WHERE debt_id = ?', m.debt_id); // các lần trả đã xóa
        q.run('DELETE FROM debts WHERE id = ?', m.debt_id);
      }
    }
    log(req.user, branchId, 'Xóa dòng kho', `${ing.name}, ${num(m.qty)} ${ing.unit}, ${m.date.split('-').reverse().join('/')}`);
  });
  res.json({ ok: true });
});

r.use(dishes);
export default r;
