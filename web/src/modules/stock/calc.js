// Tính toán sổ tồn phía giao diện (giống luật ở server để tô đỏ ngay khi gõ)
export const toNum = (v) => {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
export const fmt = (n) => (n == null ? '–' : String(Math.round(n * 100) / 100).replace('.', ','));
export const cleanNum = (v) => String(v).replace(/[^\d,.]/g, '').replace('.', ',');
const near = (a, b) => Math.abs(a - b) < 1e-6;

/** Tồn cuối phải có = đầu + nhập − xuất (null nếu chưa có tồn đầu) */
export const expectedOf = (l) => {
  const o = toNum(l.opening);
  return o == null ? null : o + (toNum(l.imported) || 0) - (toNum(l.exported) || 0);
};
export const openingWrong = (l) => {
  const o = toNum(l.opening);
  return o != null && l.prev_closing != null && !near(o, l.prev_closing);
};
export const closingWrong = (l) => {
  const e = expectedOf(l), c = toNum(l.closing);
  return e != null && c != null && !near(e, c);
};
export const isDone = (l) => toNum(l.opening) != null && toNum(l.closing) != null;
export const hasError = (l) => openingWrong(l) || closingWrong(l);
