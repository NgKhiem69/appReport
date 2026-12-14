// Phiếu sổ tồn: mỗi chi nhánh, mỗi sổ (bar / quầy), mỗi ngày 1 phiếu, nhập lúc cuối ca 4.
import crypto from 'node:crypto';
import { q, tx } from '../../core/db.js';
import { vnAt, addMinutes, vnDateStr } from '../../core/time.js';
import { activeItems, ensureStockItems, BOOKS } from './items.js';
import { checkSheet, previousClosing, recentExport } from './checks.js';

// Ngày D: mở 23h00, hạn 00h30 ngày D+1, trễ đến 01h00
export const OPEN_AT = '23:00';
export const DEADLINE_AFTER = 90; // phút sau giờ mở
export const LATE = 30;

export function sheetTimes(date) {
  const opens = vnAt(date, OPEN_AT);
  const deadline = addMinutes(opens, DEADLINE_AFTER);
  return { opens_at: opens.toISOString(), deadline_at: deadline.toISOString(), closes_at: addMinutes(deadline, LATE).toISOString() };
}

/** Ngày của phiếu đang làm: trước 6h sáng vẫn là phiếu của hôm qua */
export function currentSheetDate(now = new Date()) {
  const today = vnDateStr(now);
  if (now < vnAt(today, '06:00')) return vnDateStr(new Date(vnAt(today, '12:00').getTime() - 86400000));
  return today;
}

export function ensureSheet(branchId, book, date) {
  ensureStockItems(branchId, book);
  const t = sheetTimes(date);
  q.run(
    `INSERT OR IGNORE INTO stock_sheets (branch_id, book, date, code, opens_at, deadline_at, closes_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    branchId, book, date, crypto.randomBytes(6).toString('base64url'), t.opens_at, t.deadline_at, t.closes_at,
  );
  return q.get('SELECT * FROM stock_sheets WHERE branch_id = ? AND book = ? AND date = ?', branchId, book, date);
}

/** Số nhập: '' / null → null, '7,5' → 7.5 */
export function num(v) {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(',', '.').trim());
  if (!Number.isFinite(n)) throw new Error('Số không hợp lệ: ' + v);
  return Math.round(n * 1000) / 1000;
}

/** Dòng của phiếu: phiếu nháp lấy theo danh mục hiện tại; phiếu đã gửi giữ nguyên như lúc gửi */
function sheetLines(sheet, prev) {
  const saved = q.all('SELECT * FROM stock_lines WHERE sheet_id = ? ORDER BY position, item_id', sheet.id);
  if (sheet.status !== 'draft') {
    return saved.map((l) => ({ item_id: l.item_id, grp: l.grp, name: l.item_name, brand: l.brand, opening: l.opening, imported: l.imported, exported: l.exported, closing: l.closing, note: l.note, prev_closing: prev?.map?.[l.item_id] ?? null }));
  }
  const byId = Object.fromEntries(saved.map((l) => [l.item_id, l]));
  return activeItems(sheet.branch_id, sheet.book).map((it) => {
    const l = byId[it.id];
    const p = prev?.map?.[it.id] ?? null;
    return {
      item_id: it.id, grp: it.grp, name: it.name, brand: it.brand,
      // Chưa lưu lần nào: tồn đầu lấy từ tồn cuối hôm trước
      opening: l ? l.opening : p,
      imported: l?.imported ?? null, exported: l?.exported ?? null, closing: l?.closing ?? null, note: l?.note ?? null,
      prev_closing: p,
    };
  });
}

export function sheetDto(sheet) {
  const s = q.get(
    `SELECT s.*, b.name AS branch_name, u.name AS user_name, m.name AS confirmer_name
     FROM stock_sheets s JOIN branches b ON b.id = s.branch_id
     LEFT JOIN users u ON u.id = s.user_id LEFT JOIN users m ON m.id = s.confirmed_by WHERE s.id = ?`,
    sheet.id,
  );
  const prev = previousClosing(s);
  const lines = sheetLines(s, prev);
  const issues = s.status === 'draft' ? checkSheet(lines, prev, recentExport(s)) : JSON.parse(s.issues_json || '[]');
  return {
    id: s.id, code: s.code, book: s.book, book_label: BOOKS[s.book].label, date: s.date,
    branch_id: s.branch_id, branch_name: s.branch_name,
    opens_at: s.opens_at, deadline_at: s.deadline_at, closes_at: s.closes_at,
    status: s.status, user_name: s.user_name, submitted_at: s.submitted_at, note: s.note,
    confirmer_name: s.confirmer_name, confirmed_at: s.confirmed_at, confirm_note: s.confirm_note,
    fix_deadline: s.fix_deadline, edit_count: s.edit_count,
    ai_status: s.ai_status, ai_note: s.ai_note ? JSON.parse(s.ai_note) : null,
    prev_date: prev?.date || null,
    lines, issues,
    error_count: issues.filter((i) => i.level === 'error').length,
  };
}

/** Kiểm tra số đang nhập (chưa lưu) */
export function previewIssues(sheet, body) {
  const dto = sheetDto(sheet);
  const lines = mergeInput(dto.lines, body?.lines);
  return { issues: checkSheet(lines, previousClosing(sheet), recentExport(sheet)) };
}

function mergeInput(lines, input = []) {
  const byId = Object.fromEntries((Array.isArray(input) ? input : []).map((l) => [Number(l.item_id), l]));
  return lines.map((l) => {
    const v = byId[l.item_id];
    if (!v) return l;
    return {
      ...l,
      opening: num(v.opening), imported: num(v.imported), exported: num(v.exported), closing: num(v.closing),
      note: String(v.note ?? '').trim().slice(0, 200) || null,
    };
  });
}

/** Lưu nháp (giữ nguyên trạng thái) */
export function saveSheet(sheet, user, body, { keepUser = false } = {}) {
  const dto = sheetDto(sheet);
  const lines = mergeInput(dto.lines, body?.lines);
  tx(() => {
    q.run('DELETE FROM stock_lines WHERE sheet_id = ?', sheet.id);
    lines.forEach((l, i) => {
      q.run(
        `INSERT INTO stock_lines (sheet_id, item_id, grp, item_name, brand, position, opening, imported, exported, closing, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        sheet.id, l.item_id, l.grp, l.name, l.brand, i + 1, l.opening, l.imported, l.exported, l.closing, l.note,
      );
    });
    const note = body?.note === undefined ? dto.note : String(body.note || '').trim().slice(0, 500) || null;
    // Quản lý sửa phiếu đã gửi: tính lại sai sót
    if (sheet.status !== 'draft') {
      q.run('UPDATE stock_sheets SET issues_json = ? WHERE id = ?', JSON.stringify(checkSheet(lines, previousClosing(sheet), recentExport(sheet))), sheet.id);
    }
    q.run(`UPDATE stock_sheets SET user_id = ${keepUser ? 'COALESCE(user_id, ?)' : '?'}, note = ?, updated_at = ? WHERE id = ?`, user.id, note, new Date().toISOString(), sheet.id);
  });
  return sheetDto(sheet);
}
