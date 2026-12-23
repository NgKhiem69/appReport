// API /api/reviews: hàng chờ duyệt của quản lý, bấm Đạt / Không đạt
import { Router } from 'express';
import { q, tx } from '../../core/db.js';
import { auth, requireManager, isAdmin, canAccessBranch } from '../../core/auth.js';
import { sessionLink } from './sessions.js';
import { fileUrl } from '../../core/images.js';
import { reviewNotice } from '../notifications/events.js';
import { notifyResult } from '../zalo/notify.js';

const r = Router();
r.use(auth, requireManager);

// Hàng chờ duyệt / lịch sử duyệt
r.get('/', (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
  const params = [status];
  let where = 'sub.status = ?';
  if (!isAdmin(req.user)) {
    where += ' AND s.branch_id = ?';
    params.push(req.user.branch_id ?? -1);
  } else if (req.query.branch_id) {
    where += ' AND s.branch_id = ?';
    params.push(Number(req.query.branch_id));
  }
  const rows = q.all(
    `SELECT sub.id, sub.status, sub.timeliness, sub.submitted_at, sub.reviewed_at,
       s.code, s.date, s.slot_name, s.role, s.opens_at, s.deadline_at, b.name AS branch_name, u.name AS submitter_name,
       (SELECT COUNT(*) FROM submission_photos p WHERE p.submission_id = sub.id) AS photo_count,
       (SELECT ROUND(AVG(p.ai_score)) FROM submission_photos p WHERE p.submission_id = sub.id AND p.ai_score IS NOT NULL) AS ai_avg,
       (SELECT COUNT(*) FROM submission_photos p WHERE p.submission_id = sub.id AND p.ai_verdict = 'xem_lai') AS ai_bad,
       (SELECT COUNT(*) FROM submission_photos p WHERE p.submission_id = sub.id AND p.flags IS NOT NULL AND p.flags != '[]') AS flagged
     FROM submissions sub
     JOIN sessions s ON s.id = sub.session_id
     JOIN branches b ON b.id = s.branch_id
     LEFT JOIN users u ON u.id = sub.user_id
     WHERE ${where}
     ORDER BY sub.submitted_at ${status === 'pending' ? 'ASC' : 'DESC'}
     LIMIT 200`,
    ...params,
  );
  // 3 ảnh đầu (còn lưu) của mỗi báo cáo để hiện thu nhỏ trong danh sách
  const photosOf = (id) =>
    q.all('SELECT path FROM submission_photos WHERE submission_id = ? AND deleted_at IS NULL AND path IS NOT NULL ORDER BY item_id LIMIT 3', id).map((p) => fileUrl(p.path));
  res.json({ submissions: rows.map((x) => ({ ...x, photos: photosOf(x.id), link: sessionLink(x.code) })) });
});

// Duyệt: status = approved | rejected, photos = { [photoId]: 'dat' | 'khong_dat' }
r.post('/:id', (req, res) => {
  const sub = q.get(
    'SELECT sub.*, s.branch_id FROM submissions sub JOIN sessions s ON s.id = sub.session_id WHERE sub.id = ?',
    Number(req.params.id),
  );
  if (!sub) return res.status(404).json({ error: 'Không tìm thấy báo cáo' });
  if (!canAccessBranch(req.user, sub.branch_id)) return res.status(403).json({ error: 'Không thuộc chi nhánh của bạn' });
  if (sub.status === 'draft') return res.status(400).json({ error: 'Nhân viên chưa nộp báo cáo' });
  const status = req.body?.status;
  if (!['approved', 'rejected'].includes(status)) return res.status(400).json({ error: 'Trạng thái không hợp lệ' });
  const note = String(req.body?.note || '').trim().slice(0, 500) || null;
  if (status === 'rejected' && !note) return res.status(400).json({ error: 'Hãy ghi lý do không đạt' });
  const photos = req.body?.photos || {};

  tx(() => {
    for (const [pid, v] of Object.entries(photos)) {
      if (!['dat', 'khong_dat', null].includes(v)) continue;
      q.run('UPDATE submission_photos SET manager_verdict = ? WHERE id = ? AND submission_id = ?', v, Number(pid), sub.id);
    }
    q.run(
      'UPDATE submissions SET status = ?, reviewer_id = ?, reviewed_at = ?, review_note = ? WHERE id = ?',
      status, req.user.id, new Date().toISOString(), note, sub.id,
    );
  });
  reviewNotice(sub.id);
  res.json({ ok: true });
  notifyResult(sub.id).catch((e) => console.error('[zalo] báo kết quả lỗi:', e?.message || e));
});

export default r;
