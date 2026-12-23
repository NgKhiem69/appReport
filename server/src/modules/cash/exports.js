// Tổng hợp chốt ca thu ngân của 1 tháng thành 1 file Excel (mỗi chi nhánh 1 file), lưu trong data/exports.
// Chạy cùng giờ với sổ tồn (6h30, tháng trước chưa có file thì tạo). Phiếu chốt ca KHÔNG bị xóa sau khi xuất.
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { q } from '../../core/db.js';
import { vnDateStr } from '../../core/time.js';
import { EXPORT_DIR, prevMonth } from '../stock/exports.js';
import { notify } from '../notifications/service.js';
import { expectedCash } from './service.js';
import { mismatchOf, MISMATCH_LABEL } from './checks.js';

const STATUS_VI = { submitted: 'Đã gửi', confirmed: 'Đã xác nhận' };
const REQ_VI = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối' };
const MONEY = '#,##0';
const mm = (month) => month.split('-').reverse().join('/'); // 2026-11 → 11/2026
const dd = (ymd) => ymd.split('-').reverse().join('/');
const at = (iso) => (iso ? new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : null);

/** Tạo sheet có dòng tiêu đề in đậm, cố định khi cuộn; cột tiền định dạng #,##0 */
function sheet(wb, name, cols) {
  const ws = wb.addWorksheet(name);
  ws.columns = cols.map(({ money, ...c }) => ({ ...c, style: money ? { numFmt: MONEY } : undefined }));
  const r = ws.getRow(1);
  r.font = { bold: true };
  r.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDEDED' } };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  return ws;
}

/** Các phiếu đã gửi của 1 chi nhánh trong tháng, kèm tiền dự kiến, chênh lệch, kết quả */
export function monthClosings(branchId, month) {
  return q.all(
    `SELECT c.*, s.date, s.shift_no, s.slot_name, u.name AS user_name, cu.name AS confirmer_name
     FROM cash_closings c
     JOIN cash_shifts s ON s.id = c.shift_id
     LEFT JOIN users u ON u.id = c.user_id
     LEFT JOIN users cu ON cu.id = c.confirmed_by
     WHERE s.branch_id = ? AND substr(s.date, 1, 7) = ? AND c.status != 'draft'
     ORDER BY s.date, s.opens_at`,
    branchId, month,
  ).map((c) => {
    const issues = c.issues_json ? JSON.parse(c.issues_json) : [];
    const exp = expectedCash(c);
    return {
      ...c,
      issues,
      expected_cash: exp,
      cash_diff: exp == null || c.closing_cash == null ? null : c.closing_cash - exp,
      mismatch: mismatchOf(issues),
    };
  });
}

/** Tạo workbook tháng cho 1 chi nhánh. Trả về { wb, closingCount } */
export async function buildCashWorkbook(branchId, month) {
  const branch = q.get('SELECT name FROM branches WHERE id = ?', branchId);
  const rows = monthClosings(branchId, month);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Hệ thống quản trị';
  wb.title = `Chốt ca ${mm(month)} - ${branch?.name || ''}`;

  // 1) Tổng hợp theo ngày + dòng tổng tháng
  const sum = sheet(wb, 'Tổng hợp theo ngày', [
    { header: 'Ngày', key: 'date', width: 12 }, { header: 'Số ca đã chốt', key: 'n', width: 9 },
    { header: 'Tiền mặt bán', key: 'cash_sales', width: 14, money: true }, { header: 'Chuyển khoản', key: 'transfer', width: 14, money: true },
    { header: 'App giao hàng', key: 'delivery_app', width: 14, money: true }, { header: 'Thu khác', key: 'other_income', width: 12, money: true },
    { header: 'Chi', key: 'expenses', width: 12, money: true }, { header: 'Tiền chuyển đi', key: 'cash_moved', width: 13, money: true },
    { header: 'Số HĐ giảm giá', key: 'discount_bills', width: 10 }, { header: 'Tiền giảm giá', key: 'discount_amount', width: 13, money: true },
    { header: 'Tổng chênh lệch két', key: 'diff', width: 14, money: true }, { header: 'Số ca lệch', key: 'bad', width: 9 },
  ]);
  const KEYS = ['cash_sales', 'transfer', 'delivery_app', 'other_income', 'expenses', 'cash_moved', 'discount_bills', 'discount_amount'];
  const blank = () => Object.fromEntries([...KEYS, 'n', 'diff', 'bad'].map((k) => [k, 0]));
  const byDay = new Map();
  const total = blank();
  for (const c of rows) {
    if (!byDay.has(c.date)) byDay.set(c.date, blank());
    for (const t of [byDay.get(c.date), total]) {
      t.n++;
      for (const k of KEYS) t[k] += c[k] || 0;
      t.diff += c.cash_diff || 0;
      if (c.mismatch !== 'khop') t.bad++;
    }
  }
  for (const [date, t] of byDay) sum.addRow({ date: dd(date), ...t });
  if (rows.length) sum.addRow({ date: 'Cả tháng', ...total }).font = { bold: true };

  // 2) Từng ca
  const det = sheet(wb, 'Từng ca', [
    { header: 'Ngày', key: 'date', width: 11 }, { header: 'Ca', key: 'slot', width: 20 }, { header: 'Thu ngân', key: 'user', width: 18 },
    { header: 'Tiền đầu ca', key: 'opening_cash', width: 13, money: true }, { header: 'Tiền mặt bán', key: 'cash_sales', width: 13, money: true },
    { header: 'Chuyển khoản', key: 'transfer', width: 13, money: true }, { header: 'App giao hàng', key: 'delivery_app', width: 13, money: true },
    { header: 'Thu khác', key: 'other_income', width: 11, money: true }, { header: 'Chi', key: 'expenses', width: 11, money: true },
    { header: 'Tiền chuyển đi', key: 'cash_moved', width: 12, money: true }, { header: 'Số HĐ giảm giá', key: 'discount_bills', width: 9 },
    { header: 'Tiền giảm giá', key: 'discount_amount', width: 12, money: true }, { header: 'Két dự kiến', key: 'expected_cash', width: 13, money: true },
    { header: 'Két thực tế', key: 'closing_cash', width: 13, money: true }, { header: 'Chênh lệch', key: 'cash_diff', width: 12, money: true },
    { header: 'Kết quả', key: 'result', width: 16 }, { header: 'Lỗi hệ thống phát hiện', key: 'issues', width: 50 },
    { header: 'Ghi chú / lý do', key: 'note', width: 30 }, { header: 'Trạng thái', key: 'status', width: 13 },
    { header: 'Người xác nhận', key: 'confirmer', width: 18 }, { header: 'Ghi chú xác nhận', key: 'confirm_note', width: 24 },
    { header: 'Số lần sửa', key: 'edit_count', width: 8 },
  ]);
  for (const c of rows) {
    const row = det.addRow({
      ...c, date: dd(c.date), slot: c.slot_name, user: c.user_name, result: MISMATCH_LABEL[c.mismatch],
      issues: c.issues.map((i) => (i.level === 'error' ? '• ' : '◦ ') + i.text).join('\n') || null,
      status: STATUS_VI[c.status], confirmer: c.confirmer_name,
    });
    row.alignment = { vertical: 'top', wrapText: true };
    if (c.mismatch !== 'khop') row.getCell('result').font = { bold: true, color: { argb: 'FFC00000' } };
  }

  // 3) Sổ đồ khô
  const dry = sheet(wb, 'Sổ đồ khô', [
    { header: 'Ngày', key: 'date', width: 11 }, { header: 'Ca', key: 'slot', width: 20 }, { header: 'Món', key: 'item_name', width: 28 },
    { header: 'Tồn đầu', key: 'opening', width: 9 }, { header: 'Nhập', key: 'imported', width: 9 },
    { header: 'Thực tế đếm', key: 'actual', width: 11 }, { header: 'Đã dùng', key: 'used', width: 9 },
  ]);
  for (const c of rows) {
    for (const it of q.all('SELECT * FROM cash_closing_stock WHERE closing_id = ? ORDER BY position, item_id', c.id)) {
      const used = it.opening == null || it.actual == null ? null : it.opening + (it.imported || 0) - it.actual;
      dry.addRow({ date: dd(c.date), slot: c.slot_name, ...it, used });
    }
  }

  // 4) Đơn xin sửa
  const req = sheet(wb, 'Đơn xin sửa', [
    { header: 'Ngày ca', key: 'date', width: 11 }, { header: 'Ca', key: 'slot', width: 20 }, { header: 'Người xin', key: 'user', width: 18 },
    { header: 'Lúc xin', key: 'at', width: 18 }, { header: 'Lý do', key: 'reason', width: 36 }, { header: 'Kết quả', key: 'status', width: 11 },
    { header: 'Người duyệt', key: 'decider', width: 18 }, { header: 'Ghi chú duyệt', key: 'decide_note', width: 28 }, { header: 'Được sửa đến', key: 'until', width: 18 },
  ]);
  for (const c of rows) {
    const reqs = q.all(
      `SELECT r.*, u.name AS user_name, d.name AS decider_name FROM cash_edit_requests r
       LEFT JOIN users u ON u.id = r.user_id LEFT JOIN users d ON d.id = r.decided_by WHERE r.closing_id = ? ORDER BY r.id`,
      c.id,
    );
    for (const r of reqs) {
      req.addRow({
        date: dd(c.date), slot: c.slot_name, user: r.user_name, at: at(r.created_at), reason: r.reason,
        status: REQ_VI[r.status] || r.status, decider: r.decider_name, decide_note: r.decide_note, until: at(r.until),
      }).alignment = { vertical: 'top', wrapText: true };
    }
  }
  return { wb, closingCount: rows.length };
}

/** Tổng hợp tháng cho 1 chi nhánh: ghi file Excel, lưu vào cash_exports, báo quản lý. Không có phiếu nào → null */
export async function exportCashMonth(branchId, month) {
  const { wb, closingCount } = await buildCashWorkbook(branchId, month);
  if (!closingCount) return null;
  fs.mkdirSync(EXPORT_DIR, { recursive: true });
  const file = `chot-ca-${month}-cn${branchId}.xlsx`;
  await wb.xlsx.writeFile(path.join(EXPORT_DIR, file));
  q.run(
    `INSERT INTO cash_exports (branch_id, month, file, closing_count, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (branch_id, month) DO UPDATE SET file = excluded.file, closing_count = excluded.closing_count, created_at = excluded.created_at`,
    branchId, month, file, closingCount, new Date().toISOString(),
  );
  const branch = q.get('SELECT name FROM branches WHERE id = ?', branchId)?.name;
  notify({
    ref: `cash-export:${branchId}:${month}`, audience: 'manager', branchId, category: 'thu_ngan',
    title: `File Excel chốt ca tháng ${mm(month)} · ${branch}`,
    body: `Đã tổng hợp ${closingCount} phiếu chốt ca. Bấm để tải về (tab Theo tháng).`,
    link: '/thu-ngan?tab=thang',
  });
  return q.get('SELECT * FROM cash_exports WHERE branch_id = ? AND month = ?', branchId, month);
}

/** Chạy lúc khởi động và 6h30 mỗi sáng: tháng trước chưa có file thì tổng hợp (thường chạy sáng ngày 1) */
export async function monthlyCashExportTick(today = vnDateStr()) {
  const month = prevMonth(today);
  const done = [];
  for (const b of q.all('SELECT id FROM branches')) {
    if (q.get('SELECT 1 FROM cash_exports WHERE branch_id = ? AND month = ?', b.id, month)) continue;
    const r = await exportCashMonth(b.id, month);
    if (r) done.push(r);
  }
  return done;
}

export const listCashExports = (branchId) =>
  q.all(
    `SELECT e.id, e.branch_id, e.month, e.closing_count, e.created_at, b.name AS branch_name FROM cash_exports e
     JOIN branches b ON b.id = e.branch_id ${branchId ? 'WHERE e.branch_id = ?' : ''} ORDER BY e.month DESC, b.name`,
    ...(branchId ? [branchId] : []),
  );
