// Tên gọn, trạng thái và màu của 1 ca chốt. Dùng ở mọi tab của trang Thu ngân
import { t } from '../../core/lang/index.js';
export const MISMATCH = {
  khop: [t('Khớp'), 'green'],
  lech_tien: [t('Lệch tiền'), 'red'],
  lech_do_kho: [t('Lệch đồ khô'), 'red'],
  lech_tien_do_kho: [t('Lệch tiền + đồ khô'), 'red'],
};
export const mismatchLabel = (mm, edits) => (edits && mm !== 'khop' ? t('Đã sửa, còn ') + MISMATCH[mm][0].toLowerCase() : MISMATCH[mm]?.[0]);
export const isOff = (s) => !!s.mismatch && s.mismatch !== 'khop';

export const STATUS = { draft: [t('Chưa gửi'), 'gray'], submitted: [t('Chờ xác nhận'), 'yellow'], confirmed: [t('Đã xác nhận'), 'green'] };
const STATE = { chua_mo: [t('Chưa mở'), 'gray'], dang_mo: [t('Đang mở'), 'blue'], tre: [t('Đang trễ'), 'orange'], het_gio: [t('Bỏ lỡ'), 'red'] };

/** "Chốt ca 06h00-12h00" → "06h–12h" */
export const shortShift = (n) => n.replace(/^Chốt ca\s*/, '').replace(/(\d)h00/g, '$1h').replace('-', '–');

/** Nhãn ngắn nhất cho nút chọn ca: [chữ, màu] */
export function shiftLabel(s) {
  if (s.status === 'draft') return STATE[s.state];
  if (isOff(s)) return [t('Lệch'), 'red'];
  return s.status === 'confirmed' ? [t('Đã xong'), 'green'] : [t('Đã gửi'), 'yellow'];
}

/** Màu chấm trên lịch: ok (đã xác nhận, khớp) · wait (chờ xác nhận) · bad (lệch) · miss (hết giờ chưa gửi) · none (chưa tới giờ) */
export function shiftTone(s) {
  if (s.status === 'draft') return s.closed ? 'miss' : 'none';
  if (isOff(s)) return 'bad';
  return s.status === 'confirmed' ? 'ok' : 'wait';
}
