// Luồng chốt ca sau khi thu ngân gửi: lưu kết quả kiểm tra, AI giải thích, báo quản lý, yêu cầu sửa
import { q } from '../../core/db.js';
import { PUBLIC_URL } from '../../core/config.js';
import { closingDto } from './service.js';
import { MISMATCH_LABEL, recentAverages, vnd } from './checks.js';
import { runClosingAi } from './ai.js';
import { notifyCash } from '../zalo/notify.js';
import { cashNotice, cashFixNotice } from '../notifications/events.js';

const hhmm = (iso) =>
  new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' });
const shiftName = (s) => s.slot_name + ' ngày ' + s.date.slice(8, 10) + '/' + s.date.slice(5, 7);
export const cashLink = (code) => `${PUBLIC_URL}/thu-ngan?s=${code}`;

/** " · Đồ khô: 2 sai, 1 cần xem – Bánh quy: thừa 2; …" để quản lý thấy ngay trên chuông */
function dryDetail(kho) {
  if (!kho.length) return '';
  const errs = kho.filter((i) => i.level === 'error').length;
  const warns = kho.length - errs;
  const head = [errs ? `${errs} sai` : '', warns ? `${warns} cần xem` : ''].filter(Boolean).join(', ');
  return ` · Đồ khô: ${head} – ${kho.slice(0, 2).map((i) => i.text).join('; ')}${kho.length > 2 ? '…' : ''}`;
}

/** Thu ngân bấm Gửi: đổi trạng thái, lưu lỗi, đếm số lần sửa, chạy AI + báo Zalo (không chờ) */
export function submitClosing(s, user) {
  const before = q.get('SELECT id, submitted_at FROM cash_closings WHERE shift_id = ?', s.id);
  const c = closingDto(s);
  const resubmit = !!before.submitted_at;
  q.run(
    `UPDATE cash_closings SET status = 'submitted', submitted_at = ?, user_id = ?, issues_json = ?, fix_deadline = NULL,
       edit_count = edit_count + ?, ai_status = NULL, ai_note = NULL
     WHERE id = ? AND status != 'confirmed'`,
    new Date().toISOString(), user.id, JSON.stringify(c.issues), resubmit ? 1 : 0, before.id,
  );
  const kho = c.issues.filter((i) => i.kind === 'do_kho');
  const ok = c.mismatch === 'khop' && !kho.length;
  cashNotice(before, s, user, (resubmit && !ok ? 'Đã sửa · còn ' : '') + MISMATCH_LABEL[c.mismatch] + dryDetail(kho), ok);
  if (c.issues.length) {
    runClosingAi(before.id, c, c.issues, recentAverages(s)).catch(() => {});
  }
  if (!ok) {
    // Lỗi tiền + mọi mục đồ khô (sai và cần xem) – giống báo sổ tồn quầy
    const errs = c.issues.filter((i) => i.level === 'error' || i.kind === 'do_kho').map((i) => (i.level === 'error' ? '• ' : '• (xem) ') + i.text);
    const text = [
      `⚠️ ${shiftName(s)} – ${s.branch_name || ''}: ${resubmit ? 'Đã sửa · còn ' : ''}${MISMATCH_LABEL[c.mismatch].toLowerCase()}`,
      `Thu ngân: ${user.name}`,
      ...errs.slice(0, 8),
      errs.length > 8 ? `… và ${errs.length - 8} mục khác` : null,
      `Xem và xác nhận: ${cashLink(s.code)}`,
    ].filter(Boolean).join('\n');
    notifyCash(s.branch_id, 'cash_alert', text).catch(() => {});
  }
  return closingDto(s);
}

/** Quản lý yêu cầu thu ngân sửa: mở lại phiếu, cho sửa đến hạn */
export function requestFix(s, manager, note, hours) {
  const h = Math.min(Math.max(Number(hours) || 6, 1), 48);
  const deadline = new Date(Date.now() + h * 3600000).toISOString();
  q.run(
    `UPDATE cash_closings SET status = 'draft', confirmed_by = NULL, confirmed_at = NULL, stock_match = NULL,
       confirm_note = ?, fix_deadline = ?, fix_requested_by = ? WHERE shift_id = ?`,
    note, deadline, manager.id, s.id,
  );
  const row = q.get('SELECT c.id, c.user_id, u.name FROM cash_closings c LEFT JOIN users u ON u.id = c.user_id WHERE c.shift_id = ?', s.id);
  const cashier = row?.name;
  cashFixNotice(row.id, s, row.user_id, manager, note, deadline);
  const text = [
    `✏️ ${shiftName(s)}: ${manager.name} yêu cầu ${cashier || 'thu ngân'} sửa chốt ca`,
    `Lý do: ${note}`,
    `Hạn sửa: ${hhmm(deadline)}`,
    `Sửa tại: ${cashLink(s.code)}`,
  ].join('\n');
  notifyCash(s.branch_id, 'cash_fix', text).catch(() => {});
  return closingDto(s);
}

export { vnd };
