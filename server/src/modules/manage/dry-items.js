// Sổ đồ khô: danh mục món cho chốt ca thu ngân
import { Router } from 'express';
import { q } from '../../core/db.js';
import { requireManager, isAdmin, canAccessBranch } from '../../core/auth.js';
import { ensureDryItems } from './shifts.js';

const r = Router();
const bad = (res, msg) => res.status(400).json({ error: msg });

// ---------- Sổ đồ khô (danh mục cho chốt ca thu ngân) ----------
const dryBranch = (req) => (isAdmin(req.user) ? Number(req.query.branch_id || req.body?.branch_id) || null : req.user.branch_id);

r.get('/dry-items', requireManager, (req, res) => {
  const branchId = dryBranch(req);
  if (!branchId) return bad(res, 'Chọn chi nhánh');
  ensureDryItems(branchId);
  res.json({ items: q.all('SELECT * FROM dry_items WHERE branch_id = ? AND active = 1 ORDER BY position, id', branchId) });
});

r.post('/dry-items', requireManager, (req, res) => {
  const branchId = dryBranch(req);
  const name = String(req.body?.name || '').trim().slice(0, 80);
  if (!branchId) return bad(res, 'Chọn chi nhánh');
  if (!name) return bad(res, 'Nhập tên món');
  const pos = (q.get('SELECT MAX(position) AS m FROM dry_items WHERE branch_id = ?', branchId)?.m || 0) + 1;
  q.run('INSERT INTO dry_items (branch_id, name, position) VALUES (?, ?, ?)', branchId, name, pos);
  res.json({ ok: true });
});

function loadDry(req, res) {
  const it = q.get('SELECT * FROM dry_items WHERE id = ?', Number(req.params.id));
  if (!it || !canAccessBranch(req.user, it.branch_id)) {
    res.status(404).json({ error: 'Không có món này' });
    return null;
  }
  return it;
}

r.put('/dry-items/:id', requireManager, (req, res) => {
  const it = loadDry(req, res);
  if (!it) return;
  const name = req.body?.name === undefined ? it.name : String(req.body.name).trim().slice(0, 80);
  if (!name) return bad(res, 'Nhập tên món');
  const position = req.body?.position === undefined ? it.position : Number(req.body.position) || 0;
  q.run('UPDATE dry_items SET name = ?, position = ? WHERE id = ?', name, position, it.id);
  res.json({ ok: true });
});

r.delete('/dry-items/:id', requireManager, (req, res) => {
  const it = loadDry(req, res);
  if (!it) return;
  q.run('UPDATE dry_items SET active = 0 WHERE id = ?', it.id);
  res.json({ ok: true });
});

export default r;
