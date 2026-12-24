// Xóa hẳn 1 chi nhánh cùng mọi dữ liệu và file của nó. Không lấy lại được, nên route bắt gõ đúng tên chi nhánh
import { q, tx } from '../../core/db.js';
import { removeFile } from '../../core/images.js';

const IS_ADMIN = "instr(',' || roles || ',', ',admin,') > 0";

/** Trong chi nhánh có gì: hiện cho quản trị xem trước khi xóa */
export function branchContents(id) {
  const n = (sql) => q.get(sql, id).n;
  return {
    staff: n(`SELECT COUNT(*) AS n FROM users WHERE branch_id = ? AND NOT ${IS_ADMIN}`),
    admins: n(`SELECT COUNT(*) AS n FROM users WHERE branch_id = ? AND ${IS_ADMIN}`),
    books: n('SELECT (SELECT COUNT(*) FROM money_entries WHERE branch_id = ?1) + (SELECT COUNT(*) FROM ingredients WHERE branch_id = ?1) + (SELECT COUNT(*) FROM work_hours WHERE branch_id = ?1) + (SELECT COUNT(*) FROM daily_items WHERE branch_id = ?1) AS n'),
    reports: n('SELECT COUNT(*) AS n FROM submissions sub JOIN sessions s ON s.id = sub.session_id WHERE s.branch_id = ?'),
  };
}

/** Xóa 1 tài khoản. Việc người đó từng làm ở chi nhánh khác vẫn giữ, chỉ bỏ tên */
function deleteUser(id) {
  for (const [table, cols] of Object.entries({
    submissions: ['user_id', 'reviewer_id'],
    submission_photos: ['uploader_id'],
    slots: ['created_by'],
    slot_items: ['sample_owner_id'],
    money_entries: ['user_id', 'created_by'],
    ingredient_moves: ['created_by'],
    book_log: ['user_id'],
    work_hours: ['user_id'],
    daily_counts: ['user_id'],
    cake_closings: ['user_id'],
  })) for (const c of cols) q.run(`UPDATE ${table} SET ${c} = NULL WHERE ${c} = ?`, id);
  q.run('DELETE FROM pay_rates WHERE user_id = ?', id);
  q.run('DELETE FROM notification_seen WHERE user_id = ?', id);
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

  images.push(...q.all('SELECT photo FROM daily_items WHERE branch_id = ? AND photo IS NOT NULL', id).map((x) => x.photo));

  tx(() => {
    // Sổ tồn kho, tài chính, chấm công: bảng con xóa trước
    q.run('DELETE FROM dish_ingredients WHERE dish_id IN (SELECT id FROM dishes WHERE branch_id = ?)', id);
    q.run('DELETE FROM ingredient_moves WHERE branch_id = ?', id);
    q.run('DELETE FROM sale_items WHERE entry_id IN (SELECT id FROM money_entries WHERE branch_id = ?)', id);
    for (const t of ['money_entries', 'debts', 'funds', 'dishes', 'ingredients', 'work_hours', 'book_settings', 'book_log', 'cake_closings', 'daily_items']) q.run(`DELETE FROM ${t} WHERE branch_id = ?`, id);
    q.run('DELETE FROM meta WHERE key = ?', 'demo_kho_' + id);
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
    q.run('DELETE FROM notification_seen WHERE notification_id IN (SELECT id FROM notifications WHERE branch_id = ?)', id);
    for (const t of ['notifications', 'zalo_logs']) q.run(`DELETE FROM ${t} WHERE branch_id = ?`, id);
    q.run('DELETE FROM branches WHERE id = ?', id);
  });

  // Xóa file sau khi dữ liệu đã xóa xong. File còn chi nhánh khác dùng thì giữ
  images.forEach(removeFile);
  for (const p of samples) if (!q.get('SELECT 1 FROM slot_items WHERE sample_path = ?', p)) removeFile(p);
}
