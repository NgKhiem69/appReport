// Chuông thông báo: GET danh sách, POST đánh dấu đã xem
import { Router } from 'express';
import { auth } from '../../core/auth.js';
import { listFor, markSeen } from './service.js';

const r = Router();
r.use(auth);

r.get('/', (req, res) => res.json(listFor(req.user, { unseenOnly: req.query.unseen === '1' })));

r.post('/seen', (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : null;
  res.json({ marked: markSeen(req.user, ids), ...listFor(req.user) });
});

export default r;
