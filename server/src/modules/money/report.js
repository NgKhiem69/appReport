// Lãi lỗ của 1 khoảng ngày. Nguyên tắc để không tính trùng:
//   - Nhập hàng chỉ là tiền ra; giá vốn chỉ tính khi bán món (lấy từ sổ kho).
//   - Trả lương chỉ là tiền ra; chi phí lương tính theo giờ đã chấm công.
//   - Chuyển quỹ không phải doanh thu hay chi phí, chỉ phần phí là chi phí.
//   - Vay, trả nợ không phải doanh thu hay chi phí.
import { q } from '../../core/db.js';
import { MONEY_IN, MONEY_OUT } from './funds.js';

export const PAY = '(w.hours + w.ot * 1.5) * COALESCE(w.rate, p.rate, 0)'; // tăng ca tính 150%
const ALIVE = 'e.branch_id = ? AND e.date BETWEEN ? AND ? AND e.deleted_at IS NULL';
const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));

/** Các con số chính */
export function metrics(branchId, from, to) {
  const at = [branchId, from, to];
  const sum = q.get(
    `SELECT COALESCE(SUM(CASE WHEN kind = 'sale' THEN amount END), 0) AS revenue,
       COALESCE(SUM(CASE WHEN kind = 'sale' AND NOT EXISTS (SELECT 1 FROM sale_items s WHERE s.entry_id = e.id) THEN amount END), 0) AS no_dish,
       COALESCE(SUM(CASE WHEN kind = 'income' THEN amount END), 0) AS income,
       COALESCE(SUM(CASE WHEN kind = 'expense' THEN amount WHEN kind = 'transfer' THEN fee END), 0) AS expense,
       COALESCE(SUM(CASE WHEN kind IN (${MONEY_IN}) THEN amount END), 0) AS cash_in,
       COALESCE(SUM(CASE WHEN kind IN (${MONEY_OUT}) THEN amount WHEN kind = 'transfer' THEN fee END), 0) AS cash_out,
       COALESCE(SUM(CASE WHEN kind = 'purchase' THEN amount END), 0) AS purchases,
       COALESCE(SUM(CASE WHEN kind = 'payroll' THEN amount END), 0) AS payroll
     FROM money_entries e WHERE ${ALIVE}`, ...at,
  );
  const moves = q.get(
    `SELECT COALESCE(SUM(CASE WHEN kind = 'sale' THEN -value END), 0) AS cogs, COALESCE(SUM(CASE WHEN kind IN ('waste', 'count') THEN -value END), 0) AS loss
     FROM ingredient_moves WHERE branch_id = ? AND date BETWEEN ? AND ?`, ...at,
  );
  const extra = q.get(`SELECT COALESCE(SUM(s.qty * s.extra_cost), 0) AS n FROM sale_items s JOIN money_entries e ON e.id = s.entry_id WHERE ${ALIVE}`, ...at).n;
  const labor = q.get(`SELECT COALESCE(SUM(${PAY}), 0) AS n FROM work_hours w LEFT JOIN pay_rates p ON p.user_id = w.user_id WHERE w.branch_id = ? AND w.date BETWEEN ? AND ?`, ...at).n;
  const m = round({ ...sum, cogs: moves.cogs + extra, loss: moves.loss, labor });
  m.gross = m.revenue - m.cogs;
  m.profit = m.gross + m.income - m.expense - m.loss - m.labor;
  return m;
}

const shift = (day, n) => new Date(new Date(day).getTime() + n * 86400000).toISOString().slice(0, 10);
export const addDays = shift;

/** Ngày đầu tiên có số liệu, dùng cho "Từ trước đến nay" */
/** Ngày đầu tiên có số. branchId = null: tính chung mọi chi nhánh */
export const firstDay = (branchId) =>
  q.get(
    `SELECT MIN(d) AS d FROM (SELECT MIN(date) AS d FROM money_entries WHERE ($b IS NULL OR branch_id = $b) AND deleted_at IS NULL
     UNION ALL SELECT MIN(date) FROM ingredient_moves WHERE ($b IS NULL OR branch_id = $b) UNION ALL SELECT MIN(date) FROM work_hours WHERE ($b IS NULL OR branch_id = $b))`,
    { $b: branchId },
  ).d;

export function report(branchId, from, to) {
  const at = [branchId, from, to];
  const days = (new Date(to) - new Date(from)) / 86400000 + 1;
  const now = metrics(branchId, from, to);
  const before = metrics(branchId, shift(from, -days), shift(from, -1));

  // Từng ngày (khoảng dài thì gom theo tháng) để vẽ biểu đồ
  const len = days > 62 ? 7 : 10;
  const series = new Map();
  for (let d = from; d <= to; d = shift(d, 1)) series.set(d.slice(0, len), { key: d.slice(0, len), revenue: 0, cost: 0, cash_in: 0, cash_out: 0 });
  const add = (rows, field) => rows.forEach((x) => { series.get(x.k)[field] += x.n; });
  const key = (col) => `substr(${col}, 1, ${len}) AS k`;
  add(q.all(`SELECT ${key('date')}, SUM(amount) AS n FROM money_entries e WHERE ${ALIVE} AND kind IN ('sale', 'income') GROUP BY k`, ...at), 'revenue');
  add(q.all(`SELECT ${key('date')}, SUM(CASE WHEN kind = 'expense' THEN amount ELSE fee END) AS n FROM money_entries e WHERE ${ALIVE} AND kind IN ('expense', 'transfer') GROUP BY k`, ...at), 'cost');
  add(q.all(`SELECT ${key('date')}, SUM(-value) AS n FROM ingredient_moves WHERE branch_id = ? AND date BETWEEN ? AND ? AND kind IN ('sale', 'waste', 'count') GROUP BY k`, ...at), 'cost');
  add(q.all(`SELECT ${key('e.date')}, SUM(s.qty * s.extra_cost) AS n FROM sale_items s JOIN money_entries e ON e.id = s.entry_id WHERE ${ALIVE} GROUP BY k`, ...at), 'cost');
  add(q.all(`SELECT ${key('w.date')}, SUM(${PAY}) AS n FROM work_hours w LEFT JOIN pay_rates p ON p.user_id = w.user_id WHERE w.branch_id = ? AND w.date BETWEEN ? AND ? GROUP BY k`, ...at), 'cost');

  // Tiền thật vào, ra các quỹ (nhập hàng, trả lương, trả nợ cũng là tiền ra)
  add(q.all(`SELECT ${key('date')}, SUM(amount) AS n FROM money_entries e WHERE ${ALIVE} AND kind IN (${MONEY_IN}) GROUP BY k`, ...at), 'cash_in');
  add(q.all(`SELECT ${key('date')}, SUM(CASE WHEN kind = 'transfer' THEN fee ELSE amount END) AS n FROM money_entries e WHERE ${ALIVE} AND kind IN (${MONEY_OUT}, 'transfer') GROUP BY k`, ...at), 'cash_out');

  return {
    from, to, now, before,
    series: [...series.values()].map((x) => ({ key: x.key, revenue: Math.round(x.revenue), cost: Math.round(x.cost), cash_in: x.cash_in, cash_out: x.cash_out })),
    dishes: q.all(
      `SELECT s.name, SUM(s.qty) AS qty, SUM(s.qty * s.price) AS revenue,
         ROUND(SUM(s.qty * s.extra_cost) + SUM(COALESCE((SELECT SUM(-m.value) FROM ingredient_moves m WHERE m.sale_item_id = s.id), 0))) AS cost
       FROM sale_items s JOIN money_entries e ON e.id = s.entry_id WHERE ${ALIVE} GROUP BY COALESCE(s.dish_id, s.name) ORDER BY revenue DESC`, ...at),
    channels: q.all(`SELECT channel, SUM(amount) AS revenue FROM money_entries e WHERE ${ALIVE} AND kind = 'sale' GROUP BY channel ORDER BY revenue DESC`, ...at),
    expenses: q.all(
      `SELECT CASE WHEN kind = 'transfer' THEN 'Phí chuyển tiền' ELSE category END AS category, SUM(CASE WHEN kind = 'transfer' THEN fee ELSE amount END) AS amount
       FROM money_entries e WHERE ${ALIVE} AND (kind = 'expense' OR (kind = 'transfer' AND fee > 0)) GROUP BY 1 ORDER BY amount DESC`, ...at),
    stock_value: Math.round(q.get('SELECT COALESCE(SUM(MAX(qty, 0) * avg_cost), 0) AS n FROM ingredients WHERE branch_id = ? AND active = 1', branchId).n),
  };
}
