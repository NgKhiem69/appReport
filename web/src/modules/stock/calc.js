// Tính toán sổ tồn phía giao diện (giống server): nhân viên ghi Nhập + Tồn cuối, Xuất = Tồn đầu + Nhập − Tồn cuối
export const toNum = (v) => {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
export const fmt = (n) => (n == null ? '–' : String(Math.round(n * 100) / 100).replace('.', ','));
export const cleanNum = (v) => String(v).replace(/[^\d,.]/g, '').replace('.', ',');
const near = (a, b) => Math.abs(a - b) < 1e-6;

/** Xuất tự tính (null nếu chưa đủ tồn đầu / tồn cuối) */
export const exportOf = (l) => {
  const o = toNum(l.opening), c = toNum(l.closing);
  if (o == null || c == null) return null;
  return Math.round((o + (toNum(l.imported) || 0) - c) * 1000) / 1000;
};
export const openingWrong = (l) => {
  const o = toNum(l.opening);
  return o != null && l.prev_closing != null && !near(o, l.prev_closing);
};
/** Tồn cuối nhiều hơn tồn đầu + nhập → xuất âm */
export const exportNegative = (l) => (exportOf(l) ?? 0) < 0;
export const isDone = (l) => toNum(l.opening) != null && toNum(l.closing) != null;
export const hasError = (l) => openingWrong(l) || exportNegative(l);
