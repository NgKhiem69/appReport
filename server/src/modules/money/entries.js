// Ghi và xóa các khoản thu chi. Mỗi khoản là 1 dòng trong money_entries
import { q } from '../../core/db.js';
import { Refuse, nowIso } from '../../core/book.js';
import { removeMoves } from '../stock/ledger.js';

const COLS = ['branch_id', 'date', 'kind', 'category', 'amount', 'fee', 'fund_id', 'to_fund_id', 'debt_id', 'user_id', 'user_name', 'period', 'channel', 'note', 'created_by'];

export function addEntry(e) {
  const row = { fee: 0, ...e };
  const r = q.run(
    `INSERT INTO money_entries (${COLS.join(', ')}, created_at) VALUES (${COLS.map(() => '?').join(', ')}, ?)`,
    ...COLS.map((c) => row[c] ?? null), nowIso(),
  );
  return Number(r.lastInsertRowid);
}

/** Xóa 1 khoản: số dư quỹ tự tính lại, đơn bán thì trả nguyên liệu về kho, nhập kho thì rút hàng ra */
export function removeEntry(e) {
  if (e.deleted_at) throw new Refuse('Không tìm thấy, có thể đã bị xóa');
  q.run('UPDATE money_entries SET deleted_at = ? WHERE id = ?', nowIso(), e.id);
  removeMoves('entry_id', e.id);
}
