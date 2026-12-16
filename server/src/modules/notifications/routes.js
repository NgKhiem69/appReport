// Chuông thông báo: GET danh sách, POST đánh dấu đã xem, POST /clear xóa khỏi chuông của mình
import { Router } from 'express';
import { auth } from '../../core/auth.js';
import { listFor, markSeen, clearFor } from './service.js';

const r = Router();
r.use(auth);

r.get('/', (req, res) => res.json(listFor(req.user, { unseenOnly: req.query.unseen === '1' })));

r.post('/seen', (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : null;
  res.json({ marked: markSeen(req.user, ids), ...listFor(req.user) });
});

// Xóa khỏi chuông: { ids: [..] } hoặc {} = xóa hết
r.post('/clear', (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : null;
  res.json({ cleared: clearFor(req.user, ids), ...listFor(req.user) });
});

export default r;
