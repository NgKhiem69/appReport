// Gửi phiếu, quản lý xác nhận / yêu cầu sửa, và việc chạy mỗi phút (mời nhập, báo chưa nhập).
import { q } from '../../core/db.js';
import { PUBLIC_URL } from '../../core/config.js';
import { bookOn } from '../../core/books.js';
import { BOOKS } from './items.js';
import { sheetDto, ensureSheet, currentSheetDate } from './service.js';
import { runStockAi } from './ai.js';
import { notify, notifyOnce, markHandled, whenVN, hhmmVN, ddmm } from '../notifications/service.js';
import { fmtN } from './checks.js';
import { notifyStock } from '../zalo/notify.js';

export const path = (s) => `/${s.book === 'bar' ? 'so-ton-bar' : 'so-ton-quay'}?s=${s.code}`;
export const stockLink = (s) => PUBLIC_URL + path(s);
export const title = (s) => `${BOOKS[s.book].label} ${ddmm(s.date)} · ${s.branch_name}`;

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

/**
 * Có người sửa sổ đã gửi → báo chung: chuông của quản lý + nhân viên phụ trách sổ, và nhóm Zalo.
 * changes: [{ name, label, from, to }]
 */
export function notifyEdit(sheet, user, changes, byManager) {
  if (!changes.length) return;
  const who = (byManager && !/^quản lý/i.test(user.name) ? 'quản lý ' : '') + user.name;
  const dto = sheetDto(sheet);
  const lines = changes.filter((c) => c.field !== 'exported').map((c) => `${c.name}: ${c.label} ${fmtN(c.from)} → ${fmtN(c.to)}`);
  const body = `${who[0].toUpperCase() + who.slice(1)} sửa ${lines.length} số: ${lines.slice(0, 3).join('; ')}${lines.length > 3 ? '…' : ''}`;
  const ref = `stock-edit:${sheet.id}:${Date.now()}`;
  for (const audience of ['manager', ...BOOKS[sheet.book].roles.map((x) => 'role:' + x)]) {
    notify({ ref, audience, branchId: sheet.branch_id, category: 'so_ton', title: 'Đã sửa ' + title(dto), body, link: path(dto) });
  }
  const text = [
    `✏️ ${title(dto)} vừa được sửa bởi ${who}`,
    ...lines.slice(0, 8).map((l) => '• ' + l),
    lines.length > 8 ? `… và ${lines.length - 8} số khác` : null,
    `Xem: ${stockLink(dto)}`,
  ].filter(Boolean).join('\n');
  notifyStock(sheet.branch_id, 'stock_edit', text).catch(() => {});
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

// Món còn từ mức này trở xuống thì báo quản lý cuối ngày
export const LOW_STOCK = 3;

/** Cuối ngày (sau giờ đóng sổ): báo quản lý các món tồn cuối ≤ 3 để nhập thêm */
export function lowStockNotice(sheet) {
  if (q.get("SELECT 1 FROM notifications WHERE ref = ? AND audience = 'manager'", 'stock-low:' + sheet.id)) return null;
  const dto = sheetDto(sheet);
  if (dto.status === 'draft') return null;
  const low = dto.lines.filter((l) => l.closing != null && l.closing <= LOW_STOCK);
  if (!low.length) return null;
  const list = low.map((l) => `${l.name} ${fmtN(l.closing)}`);
  notifyOnce({
    ref: 'stock-low:' + sheet.id, audience: 'manager', branchId: sheet.branch_id, category: 'so_ton',
    title: `Sắp hết ${low.length} món · ${title(dto)}`,
    body: `Còn ≤ ${LOW_STOCK}: ${list.slice(0, 12).join(', ')}${list.length > 12 ? ` … và ${list.length - 12} món khác` : ''}`,
    link: path(dto),
  });
  return low;
}

/** Mỗi phút: tạo phiếu, mời nhập (chuông + Zalo) khi đến giờ, báo quản lý phiếu không ai nhập */
export async function stockTick(now = new Date()) {
  const date = currentSheetDate(now);
  for (const b of q.all('SELECT id FROM branches')) {
    const invites = [];
    for (const book of Object.keys(BOOKS)) {
      if (!bookOn(b.id, book)) continue; // chi nhánh đã tắt sổ này
      const s = { ...ensureSheet(b.id, book, date), branch_name: q.get('SELECT name FROM branches WHERE id = ?', b.id).name };
      const opens = new Date(s.opens_at), closes = new Date(s.closes_at);
      if (now >= opens && now <= closes && s.status === 'draft') {
        for (const role of BOOKS[book].roles) {
          notifyOnce({
            ref: 'stock-open:' + s.id, audience: 'role:' + role, branchId: b.id, category: 'so_ton',
            title: `Mời nhập ${title(s)}`, body: `Đang mở · hạn ${hhmmVN(s.deadline_at)}, trễ đến ${hhmmVN(s.closes_at)}`, link: path(s),
          });
        }
        if (!s.zalo_open_at) invites.push(s);
      }
      if (now > closes && s.status !== 'draft') lowStockNotice(s);
      if (now > closes && s.status === 'draft' && !s.missed_at) {
        q.run('UPDATE stock_sheets SET missed_at = ? WHERE id = ?', now.toISOString(), s.id);
        notify({
          ref: 'stock-miss:' + s.id, audience: 'manager', branchId: b.id, category: 'so_ton',
          title: title(s), body: `Quên · chưa gửi, hết giờ ${hhmmVN(s.closes_at)}`, link: path(s), needsAction: true,
        });
      }
    }
    // 23h: 1 tin Zalo mời ghi cả sổ quầy và sổ bar
    if (invites.length) {
      for (const s of invites) q.run('UPDATE stock_sheets SET zalo_open_at = ? WHERE id = ?', now.toISOString(), s.id);
      const text = [
        `📋 Đến giờ ghi sổ tồn ngày ${ddmm(date)} · ${invites[0].branch_name}`,
        'Chỉ cần ghi Nhập (không có thì để trống) và Tồn cuối, app tự tính Xuất.',
        ...invites.map((s) => `• ${BOOKS[s.book].label}: ${stockLink(s)}`),
        `Hạn ${hhmmVN(invites[0].deadline_at)}`,
      ].join('\n');
      await notifyStock(b.id, 'stock_open', text).catch(() => {});
    }
  }
}
