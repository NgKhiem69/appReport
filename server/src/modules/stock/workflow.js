// Gửi phiếu, quản lý xác nhận / yêu cầu sửa, và việc chạy mỗi phút (mời nhập, báo chưa nhập).
import { q } from '../../core/db.js';
import { PUBLIC_URL } from '../../core/config.js';
import { BOOKS } from './items.js';
import { sheetDto, ensureSheet, currentSheetDate } from './service.js';
import { runStockAi } from './ai.js';
import { notify, notifyOnce, markHandled, whenVN, hhmmVN, ddmm } from '../notifications/service.js';
import { notifyStock } from '../zalo/notify.js';

const path = (s) => `/${s.book === 'bar' ? 'so-ton-bar' : 'so-ton-quay'}?s=${s.code}`;
export const stockLink = (s) => PUBLIC_URL + path(s);
const title = (s) => `${BOOKS[s.book].label} ${ddmm(s.date)} · ${s.branch_name}`;

/** Nhân viên / quản lý bấm Gửi. Có sai sót vẫn gửi được – quản lý được báo. */
export function submitSheet(sheet, user) {
  const before = q.get('SELECT submitted_at FROM stock_sheets WHERE id = ?', sheet.id);
  const draft = sheetDto(sheet); // issues tính trên số đã lưu
  const now = new Date().toISOString();
  q.run(
    `UPDATE stock_sheets SET status = 'submitted', submitted_at = ?, issues_json = ?, fix_deadline = NULL,
       edit_count = edit_count + ?, ai_status = NULL, ai_note = NULL WHERE id = ?`,
    now, JSON.stringify(draft.issues), before.submitted_at ? 1 : 0, sheet.id,
  );
  const dto = sheetDto(sheet);
  const errs = dto.issues.filter((i) => i.level === 'error').length;
  const warns = dto.issues.length - errs;
  const late = new Date(now) > new Date(sheet.deadline_at) ? 'Muộn · ' : '';
  const summary = errs ? `${errs} sai sót${warns ? ` + ${warns} cần xem` : ''}` : warns ? `${warns} mục cần xem` : 'Khớp';
  notify({
    ref: 'stock:' + sheet.id, audience: 'manager', branchId: sheet.branch_id, category: 'so_ton',
    title: title(dto), body: `${late}${summary} · ${whenVN(now)} · ${user.name}`, link: path(dto),
    needsAction: dto.issues.length > 0, handled: dto.issues.length === 0,
  });
  markHandled('stock-miss:' + sheet.id);
  if (dto.issues.length) {
    runStockAi(sheet.id, dto).catch(() => {});
    const text = [
      `⚠️ ${title(dto)} có ${summary}`,
      ...dto.issues.slice(0, 5).map((i) => '• ' + i.text),
      dto.issues.length > 5 ? `… và ${dto.issues.length - 5} mục khác` : null,
      `Người nhập: ${user.name}`,
      `Xem: ${stockLink(dto)}`,
    ].filter(Boolean).join('\n');
    notifyStock(sheet.branch_id, 'stock_alert', text).catch(() => {});
  }
  return sheetDto(sheet);
}

export function confirmSheet(sheet, manager, note) {
  q.run(
    "UPDATE stock_sheets SET status = 'confirmed', confirmed_by = ?, confirmed_at = ?, confirm_note = ? WHERE id = ?",
    manager.id, new Date().toISOString(), note, sheet.id,
  );
  markHandled('stock:' + sheet.id);
  return sheetDto(sheet);
}

/** Trả lại cho nhân viên sửa trong `hours` giờ */
export function reopenSheet(sheet, manager, note, hours) {
  const h = Math.min(48, Math.max(1, Number(hours) || 2));
  const deadline = new Date(Date.now() + h * 3600000).toISOString();
  q.run(
    "UPDATE stock_sheets SET status = 'draft', confirm_note = ?, fix_deadline = ?, confirmed_by = NULL, confirmed_at = NULL WHERE id = ?",
    note, deadline, sheet.id,
  );
  markHandled('stock:' + sheet.id);
  const dto = sheetDto(sheet);
  const who = q.get('SELECT user_id FROM stock_sheets WHERE id = ?', sheet.id).user_id;
  if (who) {
    notify({
      ref: 'stock-fix:' + sheet.id, audience: 'user:' + who, branchId: sheet.branch_id, category: 'so_ton',
      title: 'Cần sửa ' + title(dto), body: `${manager.name}: ${note} · sửa trước ${whenVN(deadline)}`, link: path(dto),
    });
  }
  return dto;
}

/** Mỗi phút: tạo phiếu, mời nhập (chuông + Zalo) khi đến giờ, báo quản lý phiếu không ai nhập */
export async function stockTick(now = new Date()) {
  const date = currentSheetDate(now);
  for (const b of q.all('SELECT id FROM branches')) {
    for (const book of Object.keys(BOOKS)) {
      const s = { ...ensureSheet(b.id, book, date), branch_name: q.get('SELECT name FROM branches WHERE id = ?', b.id).name };
      const opens = new Date(s.opens_at), closes = new Date(s.closes_at);
      if (now >= opens && now <= closes && s.status === 'draft') {
        notifyOnce({
          ref: 'stock-open:' + s.id, audience: 'role:' + BOOKS[book].role, branchId: b.id, category: 'so_ton',
          title: `Mời nhập ${title(s)}`, body: `Đang mở · hạn ${hhmmVN(s.deadline_at)}, trễ đến ${hhmmVN(s.closes_at)}`, link: path(s),
        });
        if (!s.zalo_open_at) {
          q.run('UPDATE stock_sheets SET zalo_open_at = ? WHERE id = ?', now.toISOString(), s.id);
          await notifyStock(b.id, 'stock_open', `📋 Mời nhập ${title(s)} (hạn ${hhmmVN(s.deadline_at)})\n${stockLink(s)}`).catch(() => {});
        }
      }
      if (now > closes && s.status === 'draft' && !s.missed_at) {
        q.run('UPDATE stock_sheets SET missed_at = ? WHERE id = ?', now.toISOString(), s.id);
        notify({
          ref: 'stock-miss:' + s.id, audience: 'manager', branchId: b.id, category: 'so_ton',
          title: title(s), body: `Quên · chưa gửi, hết giờ ${hhmmVN(s.closes_at)}`, link: path(s), needsAction: true,
        });
      }
    }
  }
}
