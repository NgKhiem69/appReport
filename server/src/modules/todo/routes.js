// API /api/todo: số việc đang chờ quản lý (số đỏ trên menu). Quản trị xem mọi chi nhánh hoặc lọc bằng ?branch_id=
import { Router } from 'express';
import { q } from '../../core/db.js';
import { auth, requireManager, isAdmin } from '../../core/auth.js';

const r = Router();
r.use(auth, requireManager);

r.get('/', (req, res) => {
  const branch = isAdmin(req.user) ? Number(req.query.branch_id) || null : req.user.branch_id ?? -1;
  // Báo cáo ảnh chờ duyệt
  const review = q.get(
    `SELECT COUNT(*) AS n FROM submissions sub JOIN sessions s ON s.id = sub.session_id WHERE sub.status = 'pending'${branch ? ` AND s.branch_id = ${Number(branch)}` : ''}`,
  ).n;
  res.json({ review });
});

export default r;
