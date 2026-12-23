// Ca làm trên web: chữ hiển thị của 1 ca và gom khung báo cáo theo ca. Giờ ca do quản lý đặt ở trang Khung & ảnh mẫu
import { hhmm } from './api.js';

const short = (x) => x.replace(/h00$/, 'h');
/** "Chốt ca 06h00-12h30" hoặc "Pha chế đầu ca 06h00-12h30" → "06h–12h30"; tên không có giờ ca thì '' */
export const shortShift = (name) => {
  const m = /(\d\dh\d\d)-(\d\dh\d\d)$/.exec(name);
  return m ? `${short(m[1])}–${short(m[2])}` : '';
};
/** { start: '18:00', end: '00:00' } → "18h–24h" */
export const shiftText = (s) => shortShift(`${s.start.replace(':', 'h')}-${s.end === '00:00' ? '24h00' : s.end.replace(':', 'h')}`);

export const toMin = (x) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5));
export const fromMin = (m) => {
  const v = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
};

/** Giờ này (phút trong ngày) có nằm trong ca không, tính cả ca qua đêm */
function inside(shift, min) {
  const [a, b] = shift.split('–').map((x) => toMin(x.padEnd(5, '0')));
  return a < b ? min >= a && min < b : min >= a || min < b;
}
const minuteOf = (iso) => toMin(hhmm(iso));

/** Gom khung thành từng ca theo giờ vào ca: [{ name: '06h–12h', now, list }]. Khung lẻ vào ca chứa giờ mở của nó, không có thì name = '' */
export function groupByShift(sessions) {
  const names = [...new Set(sessions.map((s) => shortShift(s.slot_name)).filter(Boolean))].sort();
  const now = minuteOf(new Date().toISOString());
  const nameOf = (s) => shortShift(s.slot_name) || names.find((n) => inside(n, minuteOf(s.opens_at))) || '';
  return [...names, '']
    .map((name) => ({ name, now: !!name && inside(name, now), list: sessions.filter((s) => nameOf(s) === name) }))
    .filter((x) => x.list.length);
}
