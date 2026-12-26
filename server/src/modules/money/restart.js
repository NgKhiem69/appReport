// Làm lại phần tiền từ đầu để ghi số thật: xóa thu chi, bán hàng, công nợ, đưa 4 quỹ về 0.
// Giữ nguyên bánh, ảnh, món, công thức, nguyên liệu, số đang tồn và giá vốn
import { q, tx } from '../../core/db.js';
import { log } from '../../core/book.js';
import { vnDateStr } from '../../core/time.js';
import { addMove } from '../stock/ledger.js';
import { fundsOf } from './funds.js';

const count = (sql, id) => q.get(sql, id).n;

/** Đếm những gì sẽ bị xóa, để xem trước */
export function moneyToClear(branchId) {
  return {
    entries: q.all('SELECT kind, COUNT(*) AS n, SUM(amount) AS total, MIN(date) AS first, MAX(date) AS last FROM money_entries WHERE branch_id = ? AND deleted_at IS NULL GROUP BY kind', branchId),
    debts: count('SELECT COUNT(*) AS n FROM debts WHERE branch_id = ?', branchId),
    moves: count("SELECT COUNT(*) AS n FROM ingredient_moves WHERE branch_id = ? AND kind != 'open'", branchId),
    hours: count('SELECT COUNT(*) AS n FROM work_hours WHERE branch_id = ?', branchId),
  };
}

/** hours = true: xóa cả giờ công đã chấm (giờ công cũng bị trừ vào lãi) */
export function restartMoney(branchId, user, { hours = false } = {}) {
  tx(() => {
    // Lịch sử kho cũng tạo ra giá vốn và hao hụt trong lãi, nên gom lại thành 1 dòng "tồn đầu" bằng đúng số đang có
    q.run('DELETE FROM ingredient_moves WHERE branch_id = ?', branchId);
    for (const i of q.all('SELECT id, qty, avg_cost FROM ingredients WHERE branch_id = ? AND active = 1', branchId)) {
      const qty = Math.max(0, i.qty);
      addMove({ branch_id: branchId, ingredient_id: i.id, date: vnDateStr(), phase: 0, kind: 'open', counted: qty, qty, value: qty * i.avg_cost, created_by: user.id });
      q.run('UPDATE ingredients SET qty = ? WHERE id = ?', qty, i.id);
    }
    q.run('DELETE FROM sale_items WHERE entry_id IN (SELECT id FROM money_entries WHERE branch_id = ?)', branchId);
    q.run('DELETE FROM money_entries WHERE branch_id = ?', branchId);
    q.run('DELETE FROM debts WHERE branch_id = ?', branchId);
    fundsOf(branchId);
    q.run('UPDATE funds SET opening = 0 WHERE branch_id = ?', branchId);
    if (hours) q.run('DELETE FROM work_hours WHERE branch_id = ?', branchId);
    // Món và nguyên liệu mẫu từ giờ là của quán: bỏ dấu "dữ liệu ảo" để lệnh demo-kho --xoa không xóa nhầm số thật
    q.run('DELETE FROM meta WHERE key = ?', 'demo_kho_' + branchId);
    log(user, branchId, 'Làm lại số tiền từ đầu', hours ? 'Xóa thu chi, công nợ, giờ công, đưa 4 quỹ về 0' : 'Xóa thu chi, công nợ, đưa 4 quỹ về 0');
  });
}
