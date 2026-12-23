// Công tắc 3 sổ của từng chi nhánh (cột book_bar, book_quay, book_cash trong bảng branches).
// Tắt chỉ là ẩn: không tạo phiếu mới, không nhắc, không vào được; dữ liệu đã ghi giữ nguyên, bật lại là thấy.
import { q } from './db.js';

export const BOOK_KEYS = ['bar', 'quay', 'cash'];
export const BOOK_OFF = 'Sổ này đang tắt ở chi nhánh này';

/** { bar, quay, cash } của 1 dòng bảng branches */
const flags = (b) => Object.fromEntries(BOOK_KEYS.map((k) => [k, !!b['book_' + k]]));

/** Chi nhánh có đang dùng sổ này không */
export function bookOn(branchId, key) {
  const b = q.get('SELECT * FROM branches WHERE id = ?', branchId ?? -1);
  return !b || flags(b)[key];
}

/** Công tắc của các chi nhánh người này xem được: { [id chi nhánh]: { bar, quay, cash } } */
export function booksFor(user) {
  const rows = user.roles.includes('admin') ? q.all('SELECT * FROM branches') : q.all('SELECT * FROM branches WHERE id = ?', user.branch_id ?? -1);
  return Object.fromEntries(rows.map((b) => [b.id, flags(b)]));
}

/** Điều kiện SQL: chi nhánh ở cột `col` đang bật sổ `key` */
export const bookSql = (col, key) => `${col} IN (SELECT id FROM branches WHERE book_${key} = 1)`;
