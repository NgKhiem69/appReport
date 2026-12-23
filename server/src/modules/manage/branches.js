// Chi nhánh
import { Router } from 'express';
import { q, tx } from '../../core/db.js';
import { requireAdmin, isAdmin } from '../../core/auth.js';
import { BOOK_KEYS } from '../../core/books.js';

const r = Router();
const bad = (res, msg) => res.status(400).json({ error: msg });

// ---------- Chi nhánh ----------
r.get('/branches', (req, res) => {
  // Quản trị thấy mọi chi nhánh; quản lý và nhân viên chỉ thấy chi nhánh của mình
  const rows = isAdmin(req.user)
    ? q.all('SELECT * FROM branches ORDER BY name')
    : q.all('SELECT * FROM branches WHERE id = ?', req.user.branch_id ?? -1);
  res.json({ branches: rows });
});

/** Lưu công tắc sổ gửi kèm: { books: { bar, quay, cash } }, thiếu sổ nào thì giữ nguyên sổ đó */
function saveBooks(id, books) {
  for (const k of BOOK_KEYS) {
    if (typeof books?.[k] === 'boolean') q.run(`UPDATE branches SET book_${k} = ? WHERE id = ?`, books[k] ? 1 : 0, id);
  }
}

const cleanName = (v) => String(v || '').trim().replace(/\s+/g, ' ').slice(0, 60);
const dup = (name, id = 0) => q.get('SELECT 1 FROM branches WHERE lower(name) = lower(?) AND id != ?', name, id);

r.post('/branches', requireAdmin, (req, res) => {
  const name = cleanName(req.body?.name);
  if (!name) return bad(res, 'Thiếu tên chi nhánh');
  if (dup(name)) return bad(res, 'Đã có chi nhánh tên này');
  const ins = q.run('INSERT INTO branches (name, address) VALUES (?, ?)', name, String(req.body?.address || '').trim() || null);
  saveBooks(Number(ins.lastInsertRowid), req.body?.books);
  res.json({ branch: q.get('SELECT * FROM branches WHERE id = ?', Number(ins.lastInsertRowid)) });
});

r.put('/branches/:id', requireAdmin, (req, res) => {
  const b = q.get('SELECT * FROM branches WHERE id = ?', Number(req.params.id));
  if (!b) return res.status(404).json({ error: 'Không có chi nhánh' });
  const name = cleanName(req.body?.name ?? b.name);
  if (!name) return bad(res, 'Thiếu tên chi nhánh');
  if (dup(name, b.id)) return bad(res, 'Đã có chi nhánh tên này');
  const address = req.body?.address === undefined ? b.address : String(req.body.address || '').trim().slice(0, 200) || null;
  q.run('UPDATE branches SET name = ?, address = ? WHERE id = ?', name, address, b.id);
  saveBooks(b.id, req.body?.books);
  res.json({ branch: q.get('SELECT * FROM branches WHERE id = ?', b.id) });
});

/** Dữ liệu thật đã ghi ở chi nhánh (báo cáo ảnh, chốt ca, sổ tồn đã gửi, file Excel tháng) */
function recordedData(id) {
  const n = (sql) => q.get(sql, id).n;
  return {
    reports: n('SELECT COUNT(*) AS n FROM submissions sub JOIN sessions s ON s.id = sub.session_id WHERE s.branch_id = ?'),
    closings: n('SELECT COUNT(*) AS n FROM cash_closings WHERE branch_id = ? AND submitted_at IS NOT NULL'),
    sheets: n("SELECT COUNT(*) AS n FROM stock_sheets WHERE branch_id = ? AND status != 'draft'"),
    exports: n('SELECT COUNT(*) AS n FROM stock_exports WHERE branch_id = ?'),
  };
}

/**
 * Xóa chi nhánh. Còn nhân viên → phải chọn chi nhánh để chuyển họ sang (move_to).
 * Đã có báo cáo / sổ thật → không xóa (giữ lịch sử), chỉ đổi tên được. Dữ liệu tự sinh (khung, phiên trống, sổ nháp…) xóa theo.
 */
r.delete('/branches/:id', requireAdmin, (req, res) => {
  const b = q.get('SELECT * FROM branches WHERE id = ?', Number(req.params.id));
  if (!b) return res.status(404).json({ error: 'Không có chi nhánh' });
  if (q.get('SELECT COUNT(*) AS n FROM branches').n <= 1) return bad(res, 'Phải còn ít nhất 1 chi nhánh');
  const d = recordedData(b.id);
  const parts = [d.reports && `${d.reports} báo cáo ảnh`, d.closings && `${d.closings} chốt ca`, d.sheets && `${d.sheets} sổ tồn`, d.exports && `${d.exports} file Excel tháng`].filter(Boolean);
  if (parts.length) return bad(res, `Chi nhánh đã có ${parts.join(', ')} – không xóa được để giữ lịch sử. Có thể đổi tên chi nhánh.`);
  const staff = q.get('SELECT COUNT(*) AS n FROM users WHERE branch_id = ?', b.id).n;
  const moveTo = Number(req.body?.move_to || req.query.move_to) || null;
  if (staff) {
    if (!moveTo || moveTo === b.id || !q.get('SELECT 1 FROM branches WHERE id = ?', moveTo)) {
      return res.status(400).json({ error: `Còn ${staff} nhân viên – chọn chi nhánh để chuyển họ sang`, staff });
    }
  }
  const id = b.id;
  tx(() => {
    if (staff) q.run('UPDATE users SET branch_id = ? WHERE branch_id = ?', moveTo, id);
    const slotIds = 'SELECT id FROM slots WHERE branch_id = ?';
    const keys = q.all('SELECT DISTINCT COALESCE(item_group, \'slot:\' || id) AS k FROM slots WHERE branch_id = ?', id).map((x) => x.k);
    for (const k of keys) if (!q.get('SELECT 1 FROM slots WHERE item_group = ? AND branch_id != ?', k, id)) q.run('DELETE FROM slot_checklist WHERE list_key = ?', k);
    q.run(`DELETE FROM sessions WHERE branch_id = ?`, id);
    q.run(`DELETE FROM slot_items WHERE slot_id IN (${slotIds})`, id);
    q.run('DELETE FROM slots WHERE branch_id = ?', id);
    q.run('DELETE FROM cash_edit_requests WHERE closing_id IN (SELECT id FROM cash_closings WHERE branch_id = ?)', id);
    q.run('DELETE FROM cash_closing_stock WHERE closing_id IN (SELECT id FROM cash_closings WHERE branch_id = ?)', id);
    q.run('DELETE FROM cash_closings WHERE branch_id = ?', id);
    q.run('DELETE FROM cash_shifts WHERE branch_id = ?', id);
    q.run('DELETE FROM dry_items WHERE branch_id = ?', id);
    for (const t of ['stock_changes', 'stock_edit_requests', 'stock_lines']) q.run(`DELETE FROM ${t} WHERE sheet_id IN (SELECT id FROM stock_sheets WHERE branch_id = ?)`, id);
    q.run('DELETE FROM stock_sheets WHERE branch_id = ?', id);
    q.run('DELETE FROM stock_items WHERE branch_id = ?', id);
    q.run('DELETE FROM notification_seen WHERE notification_id IN (SELECT id FROM notifications WHERE branch_id = ?)', id);
    q.run('DELETE FROM notifications WHERE branch_id = ?', id);
    q.run('DELETE FROM zalo_logs WHERE branch_id = ?', id);
    q.run('DELETE FROM ai_knowledge WHERE branch_id = ?', id);
    q.run('DELETE FROM branches WHERE id = ?', id);
  });
  res.json({ ok: true, moved: staff });
});

export default r;
