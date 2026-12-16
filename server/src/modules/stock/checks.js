// Kiểm tra sai sót sổ tồn bằng luật (AI chỉ giải thích, không quyết định).
import { q } from '../../core/db.js';

export const fmtN = (n) => (n == null ? '–' : String(Math.round(n * 100) / 100).replace('.', ','));
const near = (a, b) => Math.abs(a - b) < 1e-6;

/** Tồn cuối của phiếu đã gửi gần nhất trước ngày này: { item_id: closing } (null nếu chưa có phiếu trước) */
export function previousClosing(sheet) {
  const prev = q.get(
    "SELECT id, date FROM stock_sheets WHERE branch_id = ? AND book = ? AND date < ? AND status != 'draft' ORDER BY date DESC LIMIT 1",
    sheet.branch_id, sheet.book, sheet.date,
  );
  if (!prev) return null;
  const map = {};
  for (const l of q.all('SELECT item_id, closing FROM stock_lines WHERE sheet_id = ?', prev.id)) map[l.item_id] = l.closing;
  return { date: prev.date, map };
}

/** Lượng xuất trung bình 7 phiếu trước: { item_id: trung bình } */
export function recentExport(sheet) {
  const rows = q.all(
    `SELECT l.item_id, AVG(COALESCE(l.exported, 0)) AS avg FROM stock_lines l
     JOIN (SELECT id FROM stock_sheets WHERE branch_id = ? AND book = ? AND date < ? AND status != 'draft' ORDER BY date DESC LIMIT 7) s
       ON s.id = l.sheet_id
     GROUP BY l.item_id`,
    sheet.branch_id, sheet.book, sheet.date,
  );
  return Object.fromEntries(rows.map((r) => [r.item_id, r.avg]));
}

/**
 * lines: [{ item_id, name, opening, imported, exported, closing }] (exported đã tự tính = đầu + nhập − cuối)
 * Trả về danh sách lỗi: { level: 'error'|'warn', code, item_id, text }
 */
export function checkSheet(lines, prev, avgExport = {}) {
  const out = [];
  const blank = [];
  for (const l of lines) {
    const { opening: o, imported: i, exported: x, closing: c } = l;
    const p = prev?.map?.[l.item_id];
    if (o != null && p != null && !near(o, p)) {
      out.push({ level: 'error', code: 'dau_lech', item_id: l.item_id, text: `${l.name}: tồn đầu ${fmtN(o)} nhưng tồn cuối hôm trước ${fmtN(p)}` });
    }
    if (x != null && x < 0 && [o, i, c].every((v) => v == null || v >= 0)) {
      out.push({
        level: 'error', code: 'xuat_am', item_id: l.item_id,
        text: `${l.name}: tồn cuối ${fmtN(c)} nhiều hơn tồn đầu ${fmtN(o)} + nhập ${fmtN(i || 0)} – quên ghi nhập hoặc đếm sai`,
      });
    } else if ([o, i, x, c].some((v) => v != null && v < 0)) {
      out.push({ level: 'error', code: 'am', item_id: l.item_id, text: `${l.name}: có số âm` });
    }
    if (o != null && c != null) {
      const exp = o + (i || 0) - (x || 0);
      if (!near(exp, c)) {
        out.push({
          level: 'error', code: 'cuoi_lech', item_id: l.item_id,
          text: `${l.name}: ${fmtN(o)} + nhập ${fmtN(i || 0)} − xuất ${fmtN(x || 0)} = ${fmtN(exp)} nhưng ghi tồn cuối ${fmtN(c)}`,
        });
      }
    } else if (o != null || i != null || x != null || c != null || p != null) {
      blank.push(l);
    }
    const avg = avgExport[l.item_id];
    if (x != null && avg > 0 && x >= 3 && x >= avg * 3) {
      out.push({ level: 'warn', code: 'bat_thuong', item_id: l.item_id, text: `${l.name}: xuất ${fmtN(x)}, gấp ${Math.round(x / avg)} lần bình thường (~${fmtN(avg)})` });
    }
  }
  if (blank.length) {
    const names = blank.slice(0, 5).map((l) => l.name).join(', ') + (blank.length > 5 ? '…' : '');
    out.push({ level: 'warn', code: 'trong', item_id: null, items: blank.map((l) => l.item_id), text: `${blank.length} món chưa ghi đủ tồn đầu / tồn cuối: ${names}` });
  }
  return out;
}
