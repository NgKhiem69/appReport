// Chi nhánh
import { Router } from 'express';
import { q } from '../../core/db.js';
import { requireAdmin, isManager } from '../../core/auth.js';

const r = Router();
const bad = (res, msg) => res.status(400).json({ error: msg });

// ---------- Chi nhánh ----------
r.get('/branches', (req, res) => {
  const rows = isManager(req.user)
    ? q.all('SELECT * FROM branches ORDER BY name')
    : q.all('SELECT * FROM branches WHERE id = ?', req.user.branch_id ?? -1);
  res.json({ branches: rows });
});

r.post('/branches', requireAdmin, (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return bad(res, 'Thiếu tên chi nhánh');
  const ins = q.run('INSERT INTO branches (name, address) VALUES (?, ?)', name, String(req.body?.address || '').trim() || null);
  res.json({ branch: q.get('SELECT * FROM branches WHERE id = ?', Number(ins.lastInsertRowid)) });
});

r.put('/branches/:id', requireAdmin, (req, res) => {
  const b = q.get('SELECT * FROM branches WHERE id = ?', Number(req.params.id));
  if (!b) return res.status(404).json({ error: 'Không có chi nhánh' });
  const name = String(req.body?.name ?? b.name).trim();
  if (!name) return bad(res, 'Thiếu tên chi nhánh');
  q.run('UPDATE branches SET name = ?, address = ? WHERE id = ?', name, req.body?.address ?? b.address, b.id);
  res.json({ ok: true });
});

export default r;
