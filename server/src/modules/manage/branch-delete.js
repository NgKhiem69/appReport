// Xóa hẳn 1 chi nhánh cùng mọi dữ liệu và file của nó. Không lấy lại được, nên route bắt gõ đúng tên chi nhánh
import fs from 'node:fs';
import path from 'node:path';
import { q, tx } from '../../core/db.js';
import { removeFile } from '../../core/images.js';
import { EXPORT_DIR } from '../stock/exports.js';

const IS_ADMIN = "instr(',' || roles || ',', ',admin,') > 0";

/** Trong chi nhánh có gì: hiện cho quản trị xem trước khi xóa */
export function branchContents(id) {
  const n = (sql) => q.get(sql, id).n;
  return {
    staff: n(`SELECT COUNT(*) AS n FROM users WHERE branch_id = ? AND NOT ${IS_ADMIN}`),
    admins: n(`SELECT COUNT(*) AS n FROM users WHERE branch_id = ? AND ${IS_ADMIN}`),
    reports: n('SELECT COUNT(*) AS n FROM submissions sub JOIN sessions s ON s.id = sub.session_id WHERE s.branch_id = ?'),
    closings: n('SELECT COUNT(*) AS n FROM cash_closings WHERE branch_id = ? AND submitted_at IS NOT NULL'),
    sheets: n("SELECT COUNT(*) AS n FROM stock_sheets WHERE branch_id = ? AND status != 'draft'"),
    exports: n('SELECT COUNT(*) AS n FROM stock_exports WHERE branch_id = ?') + n('SELECT COUNT(*) AS n FROM cash_exports WHERE branch_id = ?'),
  };
}

/** Xóa 1 tài khoản. Việc người đó từng làm ở chi nhánh khác vẫn giữ, chỉ bỏ tên */
function deleteUser(id) {
  for (const [table, cols] of Object.entries({
    submissions: ['user_id', 'reviewer_id'],
    submission_photos: ['uploader_id'],
    slots: ['created_by'],
    slot_items: ['sample_owner_id'],
    cash_closings: ['user_id', 'confirmed_by', 'fix_requested_by'],
    stock_sheets: ['user_id', 'confirmed_by'],
    stock_changes: ['user_id'],
    cash_edit_requests: ['decided_by'],
    stock_edit_requests: ['decided_by'],
  })) for (const c of cols) q.run(`UPDATE ${table} SET ${c} = NULL WHERE ${c} = ?`, id);
  for (const table of ['cash_edit_requests', 'stock_edit_requests', 'notification_seen']) q.run(`DELETE FROM ${table} WHERE user_id = ?`, id);
  q.run('DELETE FROM notification_seen WHERE notification_id IN (SELECT id FROM notifications WHERE audience = ?)', 'user:' + id);
  q.run('DELETE FROM notifications WHERE audience = ?', 'user:' + id);
  q.run('DELETE FROM users WHERE id = ?', id);
}

/** moveTo = chi nhánh nhận nhân viên; để trống thì xóa luôn tài khoản nhân viên (tài khoản quản trị luôn được giữ) */
export function deleteBranch(id, moveTo = null) {
  const images = q.all(
    `SELECT p.path FROM submission_photos p JOIN submissions sub ON sub.id = p.submission_id JOIN sessions s ON s.id = sub.session_id
     WHERE s.branch_id = ? AND p.path IS NOT NULL`, id).map((x) => x.path);
  const samples = q.all('SELECT DISTINCT i.sample_path AS path FROM slot_items i JOIN slots s ON s.id = i.slot_id WHERE s.branch_id = ? AND i.sample_path IS NOT NULL', id).map((x) => x.path);
  const excels = q.all('SELECT file FROM stock_exports WHERE branch_id = ? UNION SELECT file FROM cash_exports WHERE branch_id = ?', id, id).map((x) => x.file);

  tx(() => {
    if (moveTo) q.run('UPDATE users SET branch_id = ? WHERE branch_id = ?', moveTo, id);
    else {
      q.run(`UPDATE users SET branch_id = NULL WHERE branch_id = ? AND ${IS_ADMIN}`, id);
      for (const u of q.all('SELECT id, avatar FROM users WHERE branch_id = ?', id)) {
        if (u.avatar) images.push(u.avatar);
        deleteUser(u.id);
      }
    }
    // Ảnh vệ sinh: checklist, phiên (kéo theo báo cáo và ảnh), khung
    const keys = q.all("SELECT DISTINCT COALESCE(item_group, 'slot:' || id) AS k FROM slots WHERE branch_id = ?", id).map((x) => x.k);
    for (const k of keys) if (!q.get('SELECT 1 FROM slots WHERE item_group = ? AND branch_id != ?', k, id)) q.run('DELETE FROM slot_checklist WHERE list_key = ?', k);
    q.run('DELETE FROM sessions WHERE branch_id = ?', id);
    q.run('DELETE FROM slot_items WHERE slot_id IN (SELECT id FROM slots WHERE branch_id = ?)', id);
    q.run('DELETE FROM slots WHERE branch_id = ?', id);
    // Thu ngân
    for (const t of ['cash_edit_requests', 'cash_closing_stock']) q.run(`DELETE FROM ${t} WHERE closing_id IN (SELECT id FROM cash_closings WHERE branch_id = ?)`, id);
    // Sổ tồn
    for (const t of ['stock_changes', 'stock_edit_requests', 'stock_lines']) q.run(`DELETE FROM ${t} WHERE sheet_id IN (SELECT id FROM stock_sheets WHERE branch_id = ?)`, id);
    q.run('DELETE FROM notification_seen WHERE notification_id IN (SELECT id FROM notifications WHERE branch_id = ?)', id);
    for (const t of ['cash_closings', 'cash_shifts', 'dry_items', 'stock_sheets', 'stock_items', 'stock_exports', 'cash_exports', 'notifications', 'zalo_logs']) {
      q.run(`DELETE FROM ${t} WHERE branch_id = ?`, id);
    }
    q.run('DELETE FROM branches WHERE id = ?', id);
  });

  // Xóa file sau khi dữ liệu đã xóa xong. File còn chi nhánh khác dùng thì giữ
  images.forEach(removeFile);
  for (const p of samples) if (!q.get('SELECT 1 FROM slot_items WHERE sample_path = ?', p)) removeFile(p);
  for (const f of excels) {
    if (!q.get('SELECT 1 FROM stock_exports WHERE file = ? UNION SELECT 1 FROM cash_exports WHERE file = ?', f, f)) fs.rmSync(path.join(EXPORT_DIR, path.basename(f)), { force: true });
  }
}
