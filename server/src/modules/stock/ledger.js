// Sổ kho: mỗi lần nhập, bán, hủy, kiểm kê là 1 dòng trong ingredient_moves.
// Tồn và giá vốn của nguyên liệu luôn tính lại từ các dòng đó, nên ghi bù ngày cũ hay xóa nhầm vẫn ra số đúng
import { q } from '../../core/db.js';
import { nowIso, round3 } from '../../core/book.js';

/**
 * Đi lại toàn bộ sổ của 1 nguyên liệu theo ngày.
 * - Nhập hàng: giá vốn = bình quân của hàng đang có và hàng mới nhập.
 * - Bán, hủy: giá trị xuất theo giá vốn lúc đó.
 * - Kiểm kê: tồn = số đếm được, phần lệch là hao hụt (hoặc dư).
 */
export function replay(id) {
  const moves = q.all('SELECT * FROM ingredient_moves WHERE ingredient_id = ? ORDER BY date, phase, id', id);
  const first = moves.find((m) => (m.kind === 'in' && m.qty > 0) || (m.kind === 'open' && m.counted > 0));
  let avg = first ? first.value / (first.kind === 'open' ? first.counted : first.qty) : 0; // bán trước khi nhập: tạm tính theo giá lần nhập đầu
  let qty = 0;
  for (const m of moves) {
    if (m.kind === 'in') {
      const have = Math.max(0, qty);
      if (have + m.qty > 0) avg = (have * avg + m.value) / (have + m.qty);
      qty = round3(qty + m.qty);
      continue;
    }
    if (m.kind === 'open') {
      if (m.counted > 0) avg = m.value / m.counted;
      qty = m.counted;
      continue;
    }
    const diff = m.kind === 'count' ? round3(m.counted - qty) : m.qty;
    const value = diff * avg;
    if (diff !== m.qty || Math.abs(value - m.value) > 0.001) q.run('UPDATE ingredient_moves SET qty = ?, value = ? WHERE id = ?', diff, value, m.id);
    qty = round3(qty + diff);
  }
  q.run('UPDATE ingredients SET qty = ?, avg_cost = ? WHERE id = ?', qty, avg, id);
}

const COLS = ['branch_id', 'ingredient_id', 'date', 'phase', 'kind', 'qty', 'counted', 'value', 'note', 'entry_id', 'sale_item_id', 'debt_id', 'created_by'];
/** Ghi 1 dòng sổ. Ghi xong phải gọi replay cho nguyên liệu đó */
export function addMove(m) {
  const row = { phase: 1, qty: 0, value: 0, ...m };
  q.run(`INSERT INTO ingredient_moves (${COLS.join(', ')}, created_at) VALUES (${COLS.map(() => '?').join(', ')}, ?)`, ...COLS.map((c) => row[c] ?? null), nowIso());
}

/** Xóa các dòng sổ theo cột (id hoặc entry_id) rồi tính lại nguyên liệu liên quan */
export function removeMoves(col, value) {
  const ids = q.all(`SELECT DISTINCT ingredient_id AS id FROM ingredient_moves WHERE ${col} = ?`, value);
  q.run(`DELETE FROM ingredient_moves WHERE ${col} = ?`, value);
  ids.forEach((x) => replay(x.id));
}
