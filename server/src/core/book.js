// Dùng chung cho Sổ tồn kho, Chấm công, Tài chính: chọn chi nhánh, kiểm tra ngày / tiền / số lượng, ghi lịch sử
import { q } from './db.js';
import { isAdmin } from './auth.js';
import { vnDateStr } from './time.js';

/** Từ chối yêu cầu kèm câu giải thích. app.js trả về mã 400 và câu này */
export class Refuse extends Error {}

/** Chi nhánh của yêu cầu: quản trị chọn chi nhánh, người khác luôn là chi nhánh của mình */
export function bookBranch(req) {
  const id = (isAdmin(req.user) && Number(req.query.branch_id ?? req.body?.branch_id)) || req.user.branch_id;
  if (!id || !q.get('SELECT 1 FROM branches WHERE id = ?', id)) throw new Refuse('Chọn chi nhánh');
  return id;
}

/** Lấy 1 dòng theo id, chỉ khi nó thuộc đúng chi nhánh */
export function ownRow(table, id, branchId) {
  const row = q.get(`SELECT * FROM ${table} WHERE id = ? AND branch_id = ?`, Number(id) || 0, branchId);
  if (!row) throw new Refuse('Không tìm thấy, có thể đã bị xóa');
  return row;
}

const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s)) && new Date(s).toISOString().slice(0, 10) === s;

/** Ngày phát sinh: trống = hôm nay, không cho chọn ngày chưa tới */
export function pastDay(v) {
  const today = vnDateStr();
  const d = String(v || today);
  if (!isDay(d) || d < '2020-01-01') throw new Refuse('Ngày không hợp lệ');
  if (d > today) throw new Refuse('Chưa tới ngày này');
  return d;
}
/** Ngày tùy chọn (hạn dùng, hạn trả): trống = null */
export function anyDay(v) {
  if (!v) return null;
  if (!isDay(String(v))) throw new Refuse('Ngày không hợp lệ');
  return String(v);
}
/** Khoảng ngày xem báo cáo, mặc định tối đa 1 năm */
export function dayRange({ from, to }, years = 1) {
  const today = vnDateStr();
  const a = anyDay(from) || today.slice(0, 8) + '01';
  const b = anyDay(to) || today;
  if (a > b) throw new Refuse('Ngày bắt đầu phải trước ngày kết thúc');
  if (new Date(b) - new Date(a) > 366 * years * 86400000) throw new Refuse(`Xem tối đa ${years} năm mỗi lần`);
  return [a, b];
}
export function cleanMonth(v) {
  const m = String(v || vnDateStr().slice(0, 7));
  if (!isDay(m + '-01')) throw new Refuse('Tháng không hợp lệ');
  return m;
}

/** Số tiền nguyên đồng */
export function money(v, { zero = false } = {}) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 1e11) throw new Refuse('Số tiền không hợp lệ');
  if (!n && !zero) throw new Refuse('Nhập số tiền');
  return n;
}
export const round3 = (n) => Math.round(n * 1000) / 1000;
/** Số lượng, giữ tối đa 3 số lẻ */
export function amountOf(v, { zero = false, max = 1e9 } = {}) {
  const n = round3(Number(v));
  if (v === '' || v == null || !Number.isFinite(n) || n < 0 || n > max) throw new Refuse('Số lượng không hợp lệ');
  if (!n && !zero) throw new Refuse('Nhập số lượng');
  return n;
}
export const text = (v, max = 200) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);

export const nowIso = () => new Date().toISOString();
export const vnd = (n) => Math.round(n).toLocaleString('vi-VN') + 'đ';
export const num = (n) => Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 3 });

/** Ghi lại ai vừa làm gì, xem ở Tài chính → Thu chi */
export function log(user, branchId, action, detail) {
  q.run('INSERT INTO book_log (branch_id, user_id, user_name, action, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)', branchId, user.id, user.name, action, detail, nowIso());
}
