// Hạng mục + ảnh mẫu dùng chung: các khung cùng nhóm (vd 8 khung đầu/cuối ca của pha chế)
// có cùng danh sách hạng mục. Sửa ở 1 khung → áp dụng cho cả nhóm. Hạng mục khớp nhau theo tên.
import { q } from '../../core/db.js';
import { removeFile } from '../../core/images.js';

/** Các khung cùng nhóm với khung này (gồm cả nó). Khung không có nhóm → chỉ mình nó. */
export function groupSlots(slot) {
  if (!slot.item_group) return [slot];
  return q.all(
    'SELECT * FROM slots WHERE branch_id = ? AND item_group = ? AND (active = 1 OR id = ?) ORDER BY id',
    slot.branch_id, slot.item_group, slot.id,
  );
}

/** Hạng mục của 1 khung đang có trong nhóm (để khung mới tạo chép sang) */
export function groupTemplate(branchId, group, exceptSlotId) {
  if (!group) return [];
  const src = q.get(
    `SELECT s.id FROM slots s WHERE s.branch_id = ? AND s.item_group = ? AND s.active = 1 AND s.id != ?
       AND EXISTS (SELECT 1 FROM slot_items i WHERE i.slot_id = s.id) ORDER BY s.id LIMIT 1`,
    branchId, group, exceptSlotId,
  );
  return src ? q.all('SELECT * FROM slot_items WHERE slot_id = ? ORDER BY position, id', src.id) : [];
}

/** Thêm hạng mục vào mọi khung trong nhóm */
export function addGroupItem(slot, { title, criteria, sample_path, sample_owner_id }) {
  for (const s of groupSlots(slot)) {
    if (s.id !== slot.id && q.get('SELECT 1 FROM slot_items WHERE slot_id = ? AND title = ?', s.id, title)) continue;
    const pos = q.get('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM slot_items WHERE slot_id = ?', s.id).p;
    q.run(
      'INSERT INTO slot_items (slot_id, position, title, criteria, sample_path, sample_owner_id) VALUES (?, ?, ?, ?, ?, ?)',
      s.id, pos, title, criteria, sample_path, sample_owner_id,
    );
  }
}

/** Hạng mục cùng tên ở các khung trong nhóm (gồm chính nó) */
export function groupItems(item) {
  const slot = q.get('SELECT * FROM slots WHERE id = ?', item.slot_id);
  const ids = groupSlots(slot).map((s) => s.id);
  const others = q.all(
    `SELECT * FROM slot_items WHERE title = ? AND id != ? AND slot_id IN (${ids.map(() => '?').join(',')})`,
    item.title, item.id, ...ids,
  );
  return [item, ...others];
}

/** Sửa hạng mục ở cả nhóm. Trả về các file ảnh mẫu cũ không còn ai dùng (đã xóa). */
export function updateGroupItem(item, v) {
  const rows = groupItems(item);
  const oldPaths = new Set(rows.map((r) => r.sample_path).filter(Boolean));
  for (const r of rows) {
    q.run(
      'UPDATE slot_items SET title = ?, criteria = ?, position = ?, sample_path = ?, sample_owner_id = ? WHERE id = ?',
      v.title, v.criteria, v.position, v.sample_path, v.sample_owner_id, r.id,
    );
  }
  oldPaths.forEach(removeSampleIfUnused);
}

/** Xóa hạng mục ở cả nhóm */
export function deleteGroupItem(item) {
  const rows = groupItems(item);
  for (const r of rows) q.run('DELETE FROM slot_items WHERE id = ?', r.id);
  new Set(rows.map((r) => r.sample_path).filter(Boolean)).forEach(removeSampleIfUnused);
}

/** Xóa file ảnh mẫu khi không còn hạng mục nào dùng */
export function removeSampleIfUnused(path) {
  if (path && !q.get('SELECT 1 FROM slot_items WHERE sample_path = ?', path)) removeFile(path);
}
