// API /api/todo: số việc đang chờ quản lý ở từng trang (số đỏ trên menu). Quản trị xem mọi chi nhánh hoặc lọc bằng ?branch_id=
import { Router } from 'express';
import { q } from '../../core/db.js';
import { auth, requireManager, isAdmin } from '../../core/auth.js';
import { bookSql } from '../../core/books.js';
import { vnDateStr } from '../../core/time.js';
import { mismatchOf } from '../cash/checks.js';

const r = Router();
r.use(auth, requireManager);

const issues = (row) => JSON.parse(row.issues_json || '[]');

r.get('/', (req, res) => {
  const branch = isAdmin(req.user) ? Number(req.query.branch_id) || null : req.user.branch_id ?? -1;
  const at = (col) => (branch ? ` AND ${col} = ${Number(branch)}` : '');

  // Báo cáo ảnh chờ duyệt
  const review = q.get(
    `SELECT COUNT(*) AS n FROM submissions sub JOIN sessions s ON s.id = sub.session_id WHERE sub.status = 'pending'${at('s.branch_id')}`,
  ).n;

  // Phiếu chốt ca lệch chờ xác nhận, hoặc thu ngân đang xin sửa
  const cash = q
    .all(
      `SELECT c.issues_json, EXISTS (SELECT 1 FROM cash_edit_requests e WHERE e.closing_id = c.id AND e.status = 'pending') AS asking
       FROM cash_closings c JOIN cash_shifts s ON s.id = c.shift_id
       WHERE (c.status = 'submitted' OR asking) AND ${bookSql('s.branch_id', 'cash')}${at('s.branch_id')}`,
    )
    .filter((x) => x.asking || mismatchOf(issues(x)) !== 'khop').length;

  // Sổ tồn có chỗ sai chờ xác nhận, hoặc nhân viên đang xin sửa (30 ngày gần nhất, bằng tab Lịch sử)
  const sheets = q
    .all(
      `SELECT s.book, s.issues_json, EXISTS (SELECT 1 FROM stock_edit_requests e WHERE e.sheet_id = s.id AND e.status = 'pending') AS asking
       FROM stock_sheets s WHERE (s.status = 'submitted' OR asking) AND s.date >= ?
         AND ((s.book = 'bar' AND ${bookSql('s.branch_id', 'bar')}) OR (s.book = 'quay' AND ${bookSql('s.branch_id', 'quay')}))${at('s.branch_id')}`,
      vnDateStr(new Date(Date.now() - 29 * 86400000)),
    )
    .filter((x) => x.asking || issues(x).some((i) => i.level === 'error'));

  // Câu hỏi AI chưa trả lời được, chờ quản lý trả lời
  const question = q.get(
    `SELECT COUNT(*) AS n FROM ai_chats c JOIN users u ON u.id = c.user_id WHERE c.escalated = 1 AND c.answered = 0${at('u.branch_id')}`,
  ).n;

  const book = (name) => sheets.filter((x) => x.book === name).length;
  res.json({ review, cash, bar: book('bar'), quay: book('quay'), question });
});

export default r;
