// Tổng hợp sổ tồn bar + quầy của 1 tháng thành 1 file Excel (mỗi chi nhánh 1 file), lưu trong data/exports.
// Tổng hợp xong: báo quản lý để tải về. Dữ liệu rất nhẹ (vài trăm KB/tháng) nên KHÔNG tự xóa;
// quản trị bấm "Xóa dữ liệu tháng" khi muốn (giữ sổ ngày cuối tháng làm tồn đầu cho tháng sau).
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { bookOn } from '../../core/books.js';
import { q, tx } from '../../core/db.js';
import { DATA_DIR } from '../../core/config.js';
import { vnDateStr } from '../../core/time.js';
import { BOOKS } from './items.js';
import { notify } from '../notifications/service.js';

export const EXPORT_DIR = path.join(DATA_DIR, 'exports');
const STATUS_VI = { draft: 'Không gửi', submitted: 'Đã gửi', confirmed: 'Đã xác nhận' };
const mm = (month) => month.split('-').reverse().join('/'); // 2026-11 → 11/2026
const dd = (ymd) => ymd.split('-').reverse().join('/');

/** Tháng trước của ngày (giờ VN): '2026-12-01' → '2026-11' */
export function prevMonth(today = vnDateStr()) {
  const [y, m] = today.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

const head = (ws, cols) => {
  ws.columns = cols;
  const r = ws.getRow(1);
  r.font = { bold: true };
  r.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDEDED' } };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
};

/** Tạo workbook tháng cho 1 chi nhánh. Trả về { wb, sheetCount } */
export async function buildMonthWorkbook(branchId, month) {
  const branch = q.get('SELECT name FROM branches WHERE id = ?', branchId);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Hệ thống quản trị';
  let sheetCount = 0;
  for (const [book, meta] of Object.entries(BOOKS)) {
    const sheets = q.all(
      `SELECT s.*, u.name AS user_name FROM stock_sheets s LEFT JOIN users u ON u.id = s.user_id
       WHERE s.branch_id = ? AND s.book = ? AND substr(s.date, 1, 7) = ? ORDER BY s.date`,
      branchId, book, month,
    );
    sheetCount += sheets.length;

    // 1) Tổng hợp theo món: tồn đầu tháng, tổng nhập, tổng xuất, tồn cuối tháng
    const sum = wb.addWorksheet(`${meta.label} - tổng`);
    head(sum, [
      { header: 'Nhóm', key: 'grp', width: 16 }, { header: 'Món', key: 'name', width: 32 }, { header: 'Hãng', key: 'brand', width: 14 },
      { header: 'Tồn đầu tháng', key: 'first', width: 12 }, { header: 'Tổng nhập', key: 'imp', width: 11 },
      { header: 'Tổng xuất', key: 'exp', width: 11 }, { header: 'Tồn cuối tháng', key: 'last', width: 13 },
      { header: 'Số ngày ≤ 3', key: 'low', width: 11 },
    ]);
    // 2) Chi tiết từng ngày
    const det = wb.addWorksheet(`${meta.label} - từng ngày`);
    head(det, [
      { header: 'Ngày', key: 'date', width: 11 }, { header: 'Nhóm', key: 'grp', width: 16 }, { header: 'Món', key: 'name', width: 32 },
      { header: 'Hãng', key: 'brand', width: 14 }, { header: 'Tồn đầu', key: 'o', width: 9 }, { header: 'Nhập', key: 'i', width: 9 },
      { header: 'Xuất', key: 'x', width: 9 }, { header: 'Tồn cuối', key: 'c', width: 9 },
      { header: 'Người nhập', key: 'user', width: 18 }, { header: 'Trạng thái', key: 'status', width: 13 }, { header: 'Ghi chú', key: 'note', width: 30 },
    ]);
    const byItem = new Map();
    for (const s of sheets) {
      const lines = q.all('SELECT * FROM stock_lines WHERE sheet_id = ? ORDER BY position, item_id', s.id);
      for (const l of lines) {
        det.addRow({
          date: dd(s.date), grp: l.grp, name: l.item_name, brand: l.brand, o: l.opening, i: l.imported, x: l.exported, c: l.closing,
          user: s.user_name, status: STATUS_VI[s.status], note: l.note || (l === lines[0] ? s.note : null),
        });
        let it = byItem.get(l.item_id);
        if (!it) byItem.set(l.item_id, (it = { grp: l.grp, name: l.item_name, brand: l.brand, pos: l.position, first: null, imp: 0, exp: 0, last: null, low: 0 }));
        if (it.first == null && l.opening != null) it.first = l.opening;
        it.imp += l.imported || 0;
        it.exp += l.exported || 0;
        if (l.closing != null) {
          it.last = l.closing;
          if (l.closing <= 3) it.low++;
        }
      }
    }
    for (const it of [...byItem.values()].sort((a, b) => a.pos - b.pos)) sum.addRow(it);

    // 3) Lịch sử sửa
    const ch = wb.addWorksheet(`${meta.label} - lịch sử sửa`);
    head(ch, [
      { header: 'Ngày sổ', key: 'date', width: 11 }, { header: 'Lúc sửa', key: 'at', width: 17 }, { header: 'Người sửa', key: 'user', width: 20 },
      { header: 'Món', key: 'name', width: 30 }, { header: 'Cột', key: 'label', width: 10 }, { header: 'Từ', key: 'from', width: 8 }, { header: 'Thành', key: 'to', width: 8 },
    ]);
    for (const s of sheets) {
      for (const c of q.all('SELECT * FROM stock_changes WHERE sheet_id = ? ORDER BY id', s.id)) {
        const at = new Date(c.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
        for (const x of JSON.parse(c.changes_json)) {
          if (x.field !== 'exported') ch.addRow({ date: dd(s.date), at, user: c.user_name, name: x.name, label: x.label, from: x.from, to: x.to });
        }
      }
    }
  }
  wb.title = `Sổ tồn ${mm(month)} - ${branch?.name || ''}`;
  return { wb, sheetCount };
}

/** Tổng hợp tháng cho 1 chi nhánh: ghi file Excel, báo quản lý (không xóa dữ liệu) */
export async function exportMonth(branchId, month) {
  const { wb, sheetCount } = await buildMonthWorkbook(branchId, month);
  if (!sheetCount) return null;
  fs.mkdirSync(EXPORT_DIR, { recursive: true });
  const file = `so-ton-${month}-cn${branchId}.xlsx`;
  await wb.xlsx.writeFile(path.join(EXPORT_DIR, file));

  q.run(
    `INSERT INTO stock_exports (branch_id, month, file, sheet_count, removed_count, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (branch_id, month) DO UPDATE SET file = excluded.file, sheet_count = excluded.sheet_count,
       removed_count = stock_exports.removed_count + excluded.removed_count, created_at = excluded.created_at`,
    branchId, month, file, sheetCount, 0, new Date().toISOString(),
  );
  const branch = q.get('SELECT name FROM branches WHERE id = ?', branchId)?.name;
  notify({
    ref: `stock-export:${branchId}:${month}`, audience: 'manager', branchId, category: 'so_ton',
    title: `File Excel sổ tồn tháng ${mm(month)} · ${branch}`,
    body: `Đã tổng hợp ${sheetCount} sổ bar + quầy. Bấm để tải về (tab Lịch sử).`,
    link: `/so-ton-${bookOn(branchId, 'bar') ? 'bar' : 'quay'}?tab=history`,
  });
  return q.get('SELECT * FROM stock_exports WHERE branch_id = ? AND month = ?', branchId, month);
}

/**
 * Quản trị xóa dữ liệu sổ của 1 tháng (sau khi đã tải Excel). Giữ lại sổ đã gửi gần nhất của mỗi sổ
 * để ngày sau vẫn tự lấy được tồn đầu. Trả về số sổ đã xóa.
 */
export function removeMonthData(branchId, month) {
  let removed = 0;
  tx(() => {
    for (const book of Object.keys(BOOKS)) {
      const keep = q.get(
        "SELECT id FROM stock_sheets WHERE branch_id = ? AND book = ? AND status != 'draft' ORDER BY date DESC LIMIT 1",
        branchId, book,
      )?.id ?? -1;
      const ids = q.all(
        'SELECT id FROM stock_sheets WHERE branch_id = ? AND book = ? AND substr(date, 1, 7) = ? AND id != ?',
        branchId, book, month, keep,
      ).map((r) => r.id);
      for (const id of ids) removed += deleteSheet(id);
    }
    q.run('UPDATE stock_exports SET removed_count = removed_count + ? WHERE branch_id = ? AND month = ?', removed, branchId, month);
  });
  return removed;
}

/** Xóa 1 sổ và mọi thứ đi kèm (dòng, lịch sử sửa, thông báo). Trả về 1 nếu đã xóa. */
export function deleteSheet(id) {
  q.run('DELETE FROM stock_lines WHERE sheet_id = ?', id);
  q.run('DELETE FROM stock_changes WHERE sheet_id = ?', id);
  for (const r of q.all('SELECT id FROM stock_edit_requests WHERE sheet_id = ?', id)) {
    for (const n of q.all('SELECT id FROM notifications WHERE ref IN (?, ?)', 'stock-req:' + r.id, 'stock-req-done:' + r.id)) {
      q.run('DELETE FROM notification_seen WHERE notification_id = ?', n.id);
      q.run('DELETE FROM notifications WHERE id = ?', n.id);
    }
  }
  q.run('DELETE FROM stock_edit_requests WHERE sheet_id = ?', id);
  for (const n of q.all("SELECT id FROM notifications WHERE ref LIKE 'stock%:' || ? OR ref LIKE 'stock-edit:' || ? || ':%'", String(id), String(id))) {
    q.run('DELETE FROM notification_seen WHERE notification_id = ?', n.id);
    q.run('DELETE FROM notifications WHERE id = ?', n.id);
  }
  return q.run('DELETE FROM stock_sheets WHERE id = ?', id).changes;
}

/** Chạy lúc khởi động và 6h30 mỗi sáng: tháng trước chưa tổng hợp thì tổng hợp (thường chạy sáng ngày 1) */
export async function monthlyExportTick(today = vnDateStr()) {
  const month = prevMonth(today);
  const done = [];
  for (const b of q.all('SELECT id FROM branches')) {
    if (q.get('SELECT 1 FROM stock_exports WHERE branch_id = ? AND month = ?', b.id, month)) continue;
    const r = await exportMonth(b.id, month);
    if (r) done.push(r);
  }
  return done;
}

export const listExports = (branchId) =>
  q.all(
    `SELECT e.id, e.branch_id, e.month, e.sheet_count, e.removed_count, e.created_at, b.name AS branch_name FROM stock_exports e
     JOIN branches b ON b.id = e.branch_id ${branchId ? 'WHERE e.branch_id = ?' : ''} ORDER BY e.month DESC, b.name`,
    ...(branchId ? [branchId] : []),
  );
