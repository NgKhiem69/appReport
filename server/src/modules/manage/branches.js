// Chi nhánh
import { Router } from 'express';
import { q } from '../../core/db.js';
import { requireAdmin, isAdmin } from '../../core/auth.js';
import { BOOK_KEYS } from '../../core/books.js';
import { branchContents, deleteBranch } from './branch-delete.js';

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

// Xem trước khi xóa: chi nhánh đang có bao nhiêu nhân viên, báo cáo, sổ
r.get('/branches/:id/contents', requireAdmin, (req, res) => {
  const b = q.get('SELECT id FROM branches WHERE id = ?', Number(req.params.id));
  if (!b) return res.status(404).json({ error: 'Không có chi nhánh' });
  res.json(branchContents(b.id));
});

/**
 * Xóa hẳn chi nhánh. Còn nhân viên → chọn chuyển sang chi nhánh khác (move_to) hoặc xóa luôn (staff: 'delete').
 * Xóa nhân viên hoặc xóa báo cáo / sổ thật thì phải gõ đúng tên chi nhánh (confirm).
 */
r.delete('/branches/:id', requireAdmin, (req, res) => {
  const b = q.get('SELECT * FROM branches WHERE id = ?', Number(req.params.id));
  if (!b) return res.status(404).json({ error: 'Không có chi nhánh' });
  if (q.get('SELECT COUNT(*) AS n FROM branches').n <= 1) return bad(res, 'Phải còn ít nhất 1 chi nhánh');
  const { staff, admins, ...data } = branchContents(b.id);
  const wipe = req.body?.staff === 'delete';
  const moveTo = wipe ? null : Number(req.body?.move_to) || null;
  if (moveTo ? moveTo === b.id || !q.get('SELECT 1 FROM branches WHERE id = ?', moveTo) : staff && !wipe) {
    return res.status(400).json({ error: `Còn ${staff} nhân viên – chọn chi nhánh để chuyển họ sang`, staff });
  }
  const serious = (wipe && staff > 0) || Object.values(data).some(Boolean);
  if (serious && String(req.body?.confirm || '').trim() !== b.name) return bad(res, 'Gõ đúng tên chi nhánh để xóa hẳn');
  deleteBranch(b.id, moveTo);
  res.json({ ok: true, moved: moveTo ? staff + admins : 0 });
});

export default r;
