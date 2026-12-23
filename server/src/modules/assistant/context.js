// Dữ liệu thật đưa cho AI, lọc theo quyền người hỏi:
// nhân viên chỉ thấy việc của mình (khung của vai trò mình, sổ mình được ghi, chốt ca nếu là thu ngân);
// quản lý thấy toàn chi nhánh (kể cả sai sót, đơn chờ duyệt, món sắp hết).
import { q } from '../../core/db.js';
import { isAdmin, isManager } from '../../core/auth.js';
import { bookOn } from '../../core/books.js';
import { vnDateStr, vnAt } from '../../core/time.js';
import { hhmmVN } from '../notifications/service.js';
import { BOOKS } from '../stock/items.js';
import { currentSheetDate } from '../stock/service.js';
import { ensureCashShifts } from '../cash/shifts.js';

const ROLE_VI = { admin: 'Quản trị', manager: 'Quản lý', barista: 'Pha chế', server: 'Phục vụ', cashier: 'Thu ngân' };
const SUB_VI = { pending: 'đã nộp, chờ duyệt', approved: 'ĐẠT', rejected: 'KHÔNG ĐẠT', draft: 'đang làm dở' };
const SHEET_VI = { draft: 'chưa gửi', submitted: 'đã gửi', confirmed: 'quản lý đã xác nhận' };
const dm = (ymd) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;

function sessionState(s, now) {
  if (s.sub_status && s.sub_status !== 'draft') return SUB_VI[s.sub_status];
  if (now < new Date(s.opens_at)) return 'chưa tới giờ';
  if (now <= new Date(s.closes_at)) return s.sub_status === 'draft' ? 'đang mở, đang làm dở' : 'ĐANG MỞ, chưa nộp';
  return 'QUÊN (hết giờ, không nộp)';
}

const yesterday = (d) => vnDateStr(new Date(vnAt(d, '12:00').getTime() - 86400000));

/** Văn bản ngắn mô tả tình hình liên quan tới người hỏi */
export function userContext(user, now = new Date()) {
  const manager = isManager(user);
  const today = vnDateStr(now);
  const branches = isAdmin(user) && !user.branch_id ? q.all('SELECT id, name FROM branches ORDER BY id LIMIT 5') : q.all('SELECT id, name FROM branches WHERE id = ?', user.branch_id ?? -1);
  const out = [
    `Bây giờ: ${hhmmVN(now.toISOString())} ngày ${dm(today)}/${today.slice(0, 4)} (giờ Việt Nam).`,
    `Người hỏi: ${user.name} – ${user.roles.map((r) => ROLE_VI[r] || r).join(', ')}${branches.length === 1 ? ` – chi nhánh ${branches[0].name}` : ''}.`,
  ];

  for (const b of branches) {
    if (branches.length > 1) out.push(`\n## Chi nhánh ${b.name}`);
    // Khung ảnh hôm nay
    const roles = manager ? null : user.roles;
    const sessions = q.all(
      `SELECT s.*, sub.status AS sub_status, u.name AS sub_user FROM sessions s
       LEFT JOIN submissions sub ON sub.session_id = s.id LEFT JOIN users u ON u.id = sub.user_id
       WHERE s.branch_id = ? AND s.date = ? ORDER BY s.opens_at`,
      b.id, today,
    ).filter((s) => !roles || roles.includes(s.role));
    if (sessions.length) {
      out.push(`\nKhung ảnh hôm nay${manager ? '' : ' của bạn'} (${sessions.length}):`);
      for (const s of sessions) {
        out.push(`- ${s.slot_name} (${ROLE_VI[s.role]}), nhận ảnh ${hhmmVN(s.opens_at)}–${hhmmVN(s.closes_at)}: ${sessionState(s, now)}${manager && s.sub_user ? ` – ${s.sub_user}` : ''}`);
      }
    } else out.push('\nHôm nay chưa có khung ảnh nào' + (manager ? '.' : ' cho vai trò của bạn.'));

    // Sổ tồn
    const sheetDate = currentSheetDate(now);
    for (const [book, meta] of Object.entries(BOOKS)) {
      if (!manager && !meta.roles.some((r) => user.roles.includes(r))) continue;
      if (!bookOn(b.id, book)) {
        out.push(`- ${meta.label}: chi nhánh này đang tắt, không cần ghi.`);
        continue;
      }
      for (const date of [sheetDate, yesterday(sheetDate)]) {
        const s = q.get(
          `SELECT s.*, u.name AS user_name FROM stock_sheets s LEFT JOIN users u ON u.id = s.user_id
           WHERE s.branch_id = ? AND s.book = ? AND s.date = ?`,
          b.id, book, date,
        );
        if (!s) {
          out.push(`- ${meta.label} ${dm(date)}: chưa có phiếu.`);
          continue;
        }
        const issues = JSON.parse(s.issues_json || '[]');
        const errs = issues.filter((i) => i.level === 'error');
        let line = `- ${meta.label} ${dm(date)}: ${SHEET_VI[s.status]}${s.user_name ? `, người nhập ${s.user_name}` : ''}; ghi lúc 23h, hạn ${hhmmVN(s.deadline_at)}, trễ đến ${hhmmVN(s.closes_at)}`;
        if (manager && issues.length) line += `; ${errs.length} sai sót: ${issues.slice(0, 4).map((i) => i.text).join(' | ')}`;
        out.push(line);
        if (manager && s.status !== 'draft') {
          const low = q.all('SELECT item_name, closing FROM stock_lines WHERE sheet_id = ? AND closing IS NOT NULL AND closing <= 3 ORDER BY position', s.id);
          if (low.length) out.push(`  Món còn ≤ 3: ${low.slice(0, 15).map((l) => `${l.item_name} ${l.closing}`).join(', ')}`);
        }
      }
    }
    // Đơn xin sửa sổ
    const reqs = q.all(
      `SELECT r.status, r.reason, r.until, u.name AS user_name, s.book, s.date FROM stock_edit_requests r
       JOIN stock_sheets s ON s.id = r.sheet_id JOIN users u ON u.id = r.user_id
       WHERE s.branch_id = ? AND ${manager ? "r.status = 'pending'" : 'r.user_id = ? AND r.created_at > ?'} ORDER BY r.id DESC LIMIT 5`,
      ...(manager ? [b.id] : [b.id, user.id, new Date(now.getTime() - 3 * 86400000).toISOString()]),
    );
    for (const r of reqs.filter((x) => bookOn(b.id, x.book))) {
      out.push(`- Đơn xin sửa ${BOOKS[r.book].label} ${dm(r.date)} của ${r.user_name}: ${r.status === 'pending' ? 'chờ duyệt' : r.status === 'approved' ? `đã duyệt, sửa đến ${hhmmVN(r.until)}` : 'bị từ chối'} (lý do: ${r.reason})`);
    }
    // Chốt ca thu ngân
    const cashier = manager || user.roles.includes('cashier');
    if (cashier && !bookOn(b.id, 'cash')) out.push('- Thu ngân (chốt ca): chi nhánh này đang tắt, không cần làm.');
    else if (cashier) {
      ensureCashShifts(today);
      const cash = q.all(
        `SELECT cs.slot_name, cs.opens_at, cs.closes_at, c.status, c.issues_json, u.name AS user_name FROM cash_shifts cs
         LEFT JOIN cash_closings c ON c.shift_id = cs.id LEFT JOIN users u ON u.id = c.user_id
         WHERE cs.branch_id = ? AND cs.date = ? ORDER BY cs.shift_no`,
        b.id, today,
      );
      if (cash.length) out.push('\nChốt ca thu ngân hôm nay:');
      for (const c of cash) {
        const errs = JSON.parse(c.issues_json || '[]').filter((i) => i.level === 'error').length;
        out.push(`- ${c.slot_name} (mở ${hhmmVN(c.opens_at)}, đóng ${hhmmVN(c.closes_at)}): ${c.status ? SHEET_VI[c.status] || c.status : 'chưa làm'}${c.user_name ? ` – ${c.user_name}` : ''}${manager && errs ? `, ${errs} chỗ lệch` : ''}`);
      }
    }
  }
  return out.join('\n');
}

/** Kiến thức quản lý soạn (chung + của chi nhánh người hỏi) */
export function knowledgeText(user) {
  const rows = q.all(
    'SELECT title, content FROM ai_knowledge WHERE branch_id IS NULL OR branch_id = ? ORDER BY id',
    user.branch_id ?? -1,
  );
  return rows.map((k) => `### ${k.title}\n${k.content}`).join('\n\n');
}
