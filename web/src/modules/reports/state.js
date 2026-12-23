// Cách hiểu trạng thái 1 khung báo cáo, dùng chung cho trang chủ, trang gửi ảnh và số đỏ trên nút máy ảnh
import { t, ts } from '../../core/lang/index.js';

/** Khung đang nhận ảnh và người dùng còn phải gửi (chưa nộp, nộp dở, hoặc bị trả lại) */
export const needsPhotos = (s) =>
  ['dang_mo', 'tre'].includes(s.state) && [null, undefined, 'draft', 'rejected'].includes(s.sub_status);

/** "Pha chế đầu ca 18h00–24h00" → { group: 'Pha chế', moment: 'Đầu ca', shift: 0..3 } (ca tính theo giờ mở) */
export function slotParts(s) {
  const m = /^(.*?)\s+(đầu|giữa|cuối) ca\b/i.exec(s.slot_name);
  const hour = Number(new Date(s.opens_at).toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' })) % 24;
  const moment = m && m[2].toLowerCase();
  return {
    group: ts(m ? m[1] : s.slot_name),
    moment: m ? t(moment[0].toUpperCase() + moment.slice(1) + ' ca') : '',
    shift: Math.floor(hour / 6),
  };
}

export const shiftName = (shift) => t(['Ca đêm', 'Ca sáng', 'Ca trưa', 'Ca tối'][shift]);

/** Tên gọn để hiển thị: "Pha chế, đầu ca" */
export function slotTitle(s) {
  const { group, moment } = slotParts(s);
  return moment ? `${group}, ${moment.toLowerCase()}` : group;
}

export const SHIFTS = ['00h–06h', '06h–12h', '12h–18h', '18h–24h'];

/** Trạng thái gộp để tô màu: [loại, chữ] */
export function slotTone(s) {
  if (s.sub_status === 'approved') return ['ok', t('Đạt')];
  if (s.sub_status === 'pending') return ['wait', t('Chờ duyệt')];
  if (needsPhotos(s)) return ['open', s.sub_status === 'rejected' ? t('Cần chụp lại') : t('Đang mở')];
  if (s.sub_status === 'rejected') return ['bad', t('Không đạt')];
  if (s.state === 'het_gio') return ['bad', t('Bỏ lỡ')];
  return ['later', t('Chưa mở')];
}

/** Màu nhãn (class .badge) cho từng loại trạng thái */
export const TONE_BADGE = { ok: 'green', wait: 'yellow', open: 'blue', bad: 'red', later: 'gray' };
