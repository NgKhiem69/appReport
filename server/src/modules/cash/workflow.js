// Luồng chốt ca sau khi thu ngân gửi: lưu kết quả kiểm tra, AI giải thích, báo quản lý, yêu cầu sửa
import { q } from '../../core/db.js';
import { PUBLIC_URL } from '../../core/config.js';
import { closingDto } from './service.js';
import { MISMATCH_LABEL, recentAverages, vnd } from './checks.js';
import { runClosingAi } from './ai.js';
import { notifyCash } from '../zalo/notify.js';

const hhmm = (iso) =>
  new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' });
const shiftName = (s) => s.slot_name.replace(/^Thu ngân cuối ca\s*/i, 'Chốt ca ') + ' ngày ' + s.date.slice(8, 10) + '/' + s.date.slice(5, 7);
export const cashLink = (code) => `${PUBLIC_URL}/thu-ngan?s=${code}`;

/** Thu ngân bấm Gửi: đổi trạng thái, lưu lỗi, đếm số lần sửa, chạy AI + báo Zalo (không chờ) */
export function submitClosing(s, user) {
  const before = q.get('SELECT id, submitted_at FROM cash_closings WHERE session_id = ?', s.id);
  const c = closingDto(s);
  const resubmit = !!before.submitted_at;
  q.run(
    `UPDATE cash_closings SET status = 'submitted', submitted_at = ?, user_id = ?, issues_json = ?, fix_deadline = NULL,
       edit_count = edit_count + ?, ai_status = NULL, ai_note = NULL
     WHERE id = ? AND status != 'confirmed'`,
    new Date().toISOString(), user.id, JSON.stringify(c.issues), resubmit ? 1 : 0, before.id,
  );
  if (c.issues.length) {
    runClosingAi(before.id, c, c.issues, recentAverages(s)).catch(() => {});
  }
  if (c.mismatch !== 'khop') {
    const errs = c.issues.filter((i) => i.level === 'error').map((i) => '• ' + i.text);
    const text = [
      `⚠️ ${shiftName(s)} – ${s.branch_name || ''}: ${resubmit ? 'Đã sửa · còn ' : ''}${MISMATCH_LABEL[c.mismatch].toLowerCase()}`,
      `Thu ngân: ${user.name}`,
      ...errs.slice(0, 6),
      `Xem và xác nhận: ${cashLink(s.code)}`,
    ].join('\n');
    notifyCash(s.id, 'cash_alert', text).catch(() => {});
  }
  return closingDto(s);
}

/** Quản lý yêu cầu thu ngân sửa: mở lại phiếu, cho sửa đến hạn */
export function requestFix(s, manager, note, hours) {
  const h = Math.min(Math.max(Number(hours) || 6, 1), 48);
  const deadline = new Date(Date.now() + h * 3600000).toISOString();
  q.run(
    `UPDATE cash_closings SET status = 'draft', confirmed_by = NULL, confirmed_at = NULL, stock_match = NULL,
       confirm_note = ?, fix_deadline = ?, fix_requested_by = ? WHERE session_id = ?`,
    note, deadline, manager.id, s.id,
  );
  const cashier = q.get('SELECT u.name FROM cash_closings c JOIN users u ON u.id = c.user_id WHERE c.session_id = ?', s.id)?.name;
  const text = [
    `✏️ ${shiftName(s)}: ${manager.name} yêu cầu ${cashier || 'thu ngân'} sửa chốt ca`,
    `Lý do: ${note}`,
    `Hạn sửa: ${hhmm(deadline)}`,
    `Sửa tại: ${cashLink(s.code)}`,
  ].join('\n');
  notifyCash(s.id, 'cash_fix', text).catch(() => {});
  return closingDto(s);
}

export { vnd };
