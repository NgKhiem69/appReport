// Kiểm tra lỗi chốt ca bằng luật tính toán (chính xác, không cần AI).
// Mỗi lỗi: { level: 'error' | 'warn', kind: 'tien' | 'do_kho' | 'khac', text }
import { q } from '../../core/db.js';

const vnd = (n) => Number(n).toLocaleString('vi-VN') + 'đ';
const signed = (n) => (n > 0 ? '+' : '−') + vnd(Math.abs(n));

const LABEL = {
  opening_cash: 'Tiền đầu ca',
  cash_sales: 'Tiền mặt bán được',
  transfer: 'Chuyển khoản',
  delivery_app: 'App giao hàng',
  other_income: 'Thu khác',
  expenses: 'Chi trong ca',
  discount_amount: 'Giảm giá',
  cash_moved: 'Nộp / rút két',
  closing_cash: 'Két cuối ca',
};
// Các ô so với trung bình 7 ca trước để bắt gõ dư / thiếu số 0
const OUTLIER_KEYS = ['cash_sales', 'transfer', 'delivery_app', 'closing_cash', 'expenses'];

/** Trung bình các ô tiền của tối đa 7 ca đã gửi trước ca này (cùng chi nhánh) */
export function recentAverages(s) {
  const rows = q.all(
    `SELECT c.* FROM cash_closings c JOIN cash_shifts ss ON ss.id = c.shift_id
     WHERE c.branch_id = ? AND c.status != 'draft' AND ss.opens_at < ? ORDER BY ss.opens_at DESC LIMIT 7`,
    s.branch_id, s.opens_at,
  );
  const avg = {};
  for (const k of OUTLIER_KEYS) {
    const vals = rows.map((r) => r[k]).filter((v) => v != null && v > 0);
    if (vals.length >= 3) avg[k] = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }
  return avg;
}

/** c: dữ liệu chốt ca (dạng closingDto), avg: trung bình ca trước */
export function checkClosing(c, avg = {}) {
  const out = [];
  const m = c.money;
  const add = (level, kind, text) => out.push({ level, kind, text });

  if (c.cash_diff != null && c.cash_diff !== 0) {
    add('error', 'tien', `Két ${c.cash_diff < 0 ? 'thiếu' : 'thừa'} ${vnd(Math.abs(c.cash_diff))}: đếm được ${vnd(m.closing_cash)}, phải có ${vnd(c.expected_cash)}`);
  }
  for (const it of c.items) {
    if (it.sold != null && it.sold < 0) {
      add('error', 'do_kho', `${it.name}: thực tế ${it.actual} nhiều hơn tồn đầu ${it.opening} + nhập ${it.imported || 0} (thừa ${-it.sold})`);
    }
  }
  for (const [k, label] of Object.entries(LABEL)) {
    const v = m[k];
    if (v != null && v !== 0 && Math.abs(v) % 1000 !== 0) add('warn', 'tien', `${label} ${vnd(v)} có số lẻ dưới 1.000đ – có thể gõ nhầm`);
  }
  if ((m.discount_bills || 0) > 0 && !m.discount_amount) add('warn', 'tien', `Có ${m.discount_bills} bill giảm giá nhưng chưa ghi số tiền giảm`);
  if ((m.discount_amount || 0) > 0 && !m.discount_bills) add('warn', 'tien', 'Có tiền giảm giá nhưng chưa ghi số bill');
  if ((m.expenses || 0) > 0 && !String(c.note || '').trim()) add('warn', 'tien', `Có chi ${vnd(m.expenses)} nhưng chưa ghi lý do chi vào ghi chú`);
  for (const k of OUTLIER_KEYS) {
    const v = m[k];
    const a = avg[k];
    if (!a || v == null || v <= 0) continue;
    if (v >= a * 5) add('warn', 'tien', `${LABEL[k]} ${vnd(v)} gấp ${Math.round(v / a)} lần trung bình 7 ca (${vnd(a)}) – có thể gõ dư số 0`);
    else if (v * 5 <= a) add('warn', 'tien', `${LABEL[k]} ${vnd(v)} chỉ bằng 1/${Math.round(a / v)} trung bình 7 ca (${vnd(a)}) – có thể gõ thiếu số 0`);
  }
  return out;
}

/** Nhãn trạng thái lệch: khop | lech_tien | lech_do_kho | lech_tien_do_kho */
export function mismatchOf(issues) {
  const tien = issues.some((i) => i.level === 'error' && i.kind === 'tien');
  const kho = issues.some((i) => i.level === 'error' && i.kind === 'do_kho');
  return tien && kho ? 'lech_tien_do_kho' : tien ? 'lech_tien' : kho ? 'lech_do_kho' : 'khop';
}

export const MISMATCH_LABEL = {
  khop: 'Khớp',
  lech_tien: 'Lệch tiền',
  lech_do_kho: 'Lệch đồ khô',
  lech_tien_do_kho: 'Lệch tiền + đồ khô',
};

export { vnd, signed };
