// Mọi tính toán giờ theo giờ Việt Nam (UTC+7, không có giờ mùa hè)
export const TZ = 'Asia/Ho_Chi_Minh';

const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

/** 'YYYY-MM-DD' theo giờ VN */
export function vnDateStr(d = new Date()) {
  return dateFmt.format(d);
}

/** 0 = Chủ nhật ... 6 = Thứ bảy */
export function vnWeekday(dateStr) {
  return new Date(`${dateStr}T12:00:00+07:00`).getUTCDay();
}

/** Date từ ngày + 'HH:mm' giờ VN */
export function vnAt(dateStr, hhmm) {
  return new Date(`${dateStr}T${hhmm}:00+07:00`);
}

export function addMinutes(d, m) {
  return new Date(d.getTime() + m * 60000);
}

export function isHHmm(s) {
  return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

/** '06/12/2026' -> '2026-12-06' */
export function parseVnDate(s) {
  const m = String(s || '').match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (!m) return null;
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/** '7:05' / '21:58' -> 'HH:mm' */
export function parseHHmm(s) {
  const m = String(s || '').match(/(\d{1,2})[:h](\d{2})/);
  if (!m) return null;
  const v = `${m[1].padStart(2, '0')}:${m[2]}`;
  return isHHmm(v) ? v : null;
}
