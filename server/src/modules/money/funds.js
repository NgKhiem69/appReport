// 4 quỹ của mỗi chi nhánh và số dư. Số dư luôn tính lại từ các khoản thu chi, không lưu riêng nên không lệch
import { q } from '../../core/db.js';
import { Refuse } from '../../core/book.js';

export const FUND_KINDS = ['cash', 'bank', 'pos', 'app'];
export const MONEY_IN = "'sale', 'income', 'debt_in'";
export const MONEY_OUT = "'expense', 'purchase', 'payroll', 'debt_out'";

/** Quỹ của chi nhánh (tự tạo lần đầu), chưa kèm số dư */
export function fundsOf(branchId) {
  for (const k of FUND_KINDS) q.run('INSERT OR IGNORE INTO funds (branch_id, kind) VALUES (?, ?)', branchId, k);
  return q.all('SELECT id, kind, opening FROM funds WHERE branch_id = ? ORDER BY id', branchId);
}

export function fundOf(id, branchId) {
  const f = fundsOf(branchId).find((x) => x.id === Number(id));
  if (!f) throw new Refuse('Chọn quỹ');
  return f;
}

/** Số dư = đầu kỳ + tiền vào − tiền ra. Chuyển quỹ: quỹ đi bị trừ đủ, quỹ đến nhận phần còn lại sau phí */
export function balances(branchId) {
  return fundsOf(branchId).map((f) => {
    const s = q.get(
      `SELECT COALESCE(SUM(CASE WHEN kind IN (${MONEY_IN}) AND fund_id = $f THEN amount WHEN kind = 'transfer' AND to_fund_id = $f THEN amount - fee END), 0) AS got,
              COALESCE(SUM(CASE WHEN fund_id = $f AND kind IN (${MONEY_OUT}, 'transfer') THEN amount END), 0) AS spent
       FROM money_entries WHERE branch_id = $b AND deleted_at IS NULL AND (fund_id = $f OR to_fund_id = $f)`,
      { $f: f.id, $b: branchId },
    );
    return { ...f, got: s.got, spent: s.spent, balance: f.opening + s.got - s.spent };
  });
}
