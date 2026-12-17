// API /api/sessions: danh sách phiên báo cáo, xem 1 phiên, nộp ảnh từng hạng mục, tích checklist, gửi báo cáo
import { Router } from 'express';
import { q, tx } from '../../core/db.js';
import { auth, isAdmin, isManager, canAccessBranch } from '../../core/auth.js';
import { ensureSessionsForDate, sessionState, sessionLink } from './sessions.js';
import { vnDateStr, vnAt } from '../../core/time.js';
import { upload, saveJpeg, sha256, fileUrl, removeFile } from '../../core/images.js';
import { aiEnabled } from './ai.js';
import { submissionNotice } from '../notifications/events.js';
import { enqueueAi, computeFlags } from './checks.js';
import { checklistResult, getChecklist } from '../manage/checklists.js';

const r = Router();
r.use(auth);

const parse = (s, d) => {
  try {
    return s ? JSON.parse(s) : d;
  } catch {
    return d;
  }
};

export function photoDto(p) {
  if (!p) return null;
  return {
    id: p.id,
    url: fileUrl(p.path),
    deleted: !!p.deleted_at,
    uploaded_at: p.uploaded_at,
    ai_status: p.ai_status,
    ai_score: p.ai_score,
    ai_verdict: p.ai_verdict,
    ai_reason: p.ai_reason,
    stamp: parse(p.stamp_json, null),
    flags: parse(p.flags, []),
    manager_verdict: p.manager_verdict,
  };
}

function loadSession(req, res) {
  const s = q.get(
    'SELECT s.*, b.name AS branch_name FROM sessions s JOIN branches b ON b.id = s.branch_id WHERE s.code = ?',
    req.params.code,
  );
  if (!s) {
    res.status(404).json({ error: 'Không tìm thấy phiên báo cáo' });
    return null;
  }
  if (!canAccessBranch(req.user, s.branch_id)) {
    res.status(403).json({ error: 'Bạn không thuộc chi nhánh này' });
    return null;
  }
  return s;
}

const getSubmission = (sessionId) => q.get('SELECT * FROM submissions WHERE session_id = ?', sessionId);

function canEdit(user, s, sub) {
  const state = sessionState(s);
  if (state !== 'dang_mo' && state !== 'tre') return false;
  if (sub && !['draft', 'rejected'].includes(sub.status)) return false;
  return isManager(user) || user.roles.includes(s.role);
}

// Danh sách phiên theo ngày
r.get('/', (req, res) => {
  const today = vnDateStr();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : today;
  if (date === today) ensureSessionsForDate(date);
  const params = [date];
  let where = 's.date = ?';
  if (date === today) {
    // Khung 23:45 hôm qua còn nhận trễ sang 00:xx hôm nay
    const y = vnDateStr(new Date(vnAt(today, '12:00').getTime() - 86400000));
    where = '(s.date = ? OR (s.date = ? AND s.closes_at > ?))';
    params.push(y, new Date().toISOString());
  }
  if (isAdmin(req.user)) {
    if (req.query.branch_id) {
      where += ' AND s.branch_id = ?';
      params.push(Number(req.query.branch_id));
    }
  } else {
    where += ' AND s.branch_id = ?';
    params.push(req.user.branch_id ?? -1);
  }
  let rows = q.all(
    `SELECT s.*, b.name AS branch_name,
       sub.id AS sub_id, sub.status AS sub_status, sub.timeliness, sub.submitted_at, u.name AS submitter_name,
       (SELECT COUNT(*) FROM slot_items i WHERE i.slot_id = s.slot_id) AS item_count,
       (SELECT COUNT(*) FROM submission_photos p WHERE p.submission_id = sub.id) AS photo_count,
       (SELECT ROUND(AVG(p.ai_score)) FROM submission_photos p WHERE p.submission_id = sub.id AND p.ai_score IS NOT NULL) AS ai_avg,
       (SELECT COUNT(*) FROM submission_photos p WHERE p.submission_id = sub.id AND p.flags IS NOT NULL AND p.flags != '[]') AS flagged
     FROM sessions s
     JOIN branches b ON b.id = s.branch_id
     LEFT JOIN submissions sub ON sub.session_id = s.id
     LEFT JOIN users u ON u.id = sub.user_id
     WHERE ${where}
     ORDER BY s.opens_at, s.slot_name`,
    ...params,
  );
  if (req.query.mine === '1' && !isManager(req.user)) rows = rows.filter((x) => req.user.roles.includes(x.role));
  res.json({
    date,
    sessions: rows.map((x) => ({ ...x, state: sessionState(x), link: sessionLink(x.code) })),
  });
});

// Chi tiết 1 phiên (dùng cho cả nộp và duyệt)
r.get('/:code', (req, res) => {
  const s = loadSession(req, res);
  if (!s) return;
  const items = q.all('SELECT * FROM slot_items WHERE slot_id = ? ORDER BY position, id', s.slot_id);
  const sub = getSubmission(s.id);
  const photos = sub ? q.all('SELECT * FROM submission_photos WHERE submission_id = ?', sub.id) : [];
  const byItem = Object.fromEntries(photos.map((p) => [p.item_id, p]));
  const name = (id) => (id ? q.get('SELECT name FROM users WHERE id = ?', id)?.name : null);

  const slot = q.get('SELECT * FROM slots WHERE id = ?', s.slot_id);
  res.json({
    session: { ...s, state: sessionState(s), link: sessionLink(s.code) },
    checklist: checklistResult(slot, sub),
    incident: sub?.incident || '',
    items: items.map((it) => ({
      id: it.id,
      title: it.title,
      criteria: it.criteria,
      sample_url: fileUrl(it.sample_path),
      photo: photoDto(byItem[it.id]),
    })),
    submission: sub
      ? {
          id: sub.id,
          status: sub.status,
          timeliness: sub.timeliness,
          submitted_at: sub.submitted_at,
          submitter_name: name(sub.user_id),
          reviewer_name: name(sub.reviewer_id),
          reviewed_at: sub.reviewed_at,
          review_note: sub.review_note,
        }
      : null,
    can_edit: canEdit(req.user, s, sub),
    can_review: isManager(req.user) && !!sub && sub.status !== 'draft',
    ai_enabled: aiEnabled,
  });
});

// Tải ảnh cho 1 hạng mục
r.post('/:code/items/:itemId/photo', upload.single('photo'), async (req, res) => {
  const s = loadSession(req, res);
  if (!s) return;
  const item = q.get('SELECT * FROM slot_items WHERE id = ? AND slot_id = ?', Number(req.params.itemId), s.slot_id);
  if (!item) return res.status(404).json({ error: 'Không có hạng mục này' });
  if (!req.file) return res.status(400).json({ error: 'Chưa chọn ảnh' });
  if (!canEdit(req.user, s, getSubmission(s.id))) {
    return res.status(400).json({ error: 'Phiên này không nhận ảnh nữa (hết giờ hoặc đã nộp)' });
  }

  const hash = sha256(req.file.buffer);
  const rel = await saveJpeg(req.file.buffer, `submissions/${s.date}`);
  const now = new Date().toISOString();

  const { photoId, oldPath } = tx(() => {
    let sub = getSubmission(s.id);
    if (!sub) {
      const ins = q.run("INSERT INTO submissions (session_id, user_id, status) VALUES (?, ?, 'draft')", s.id, req.user.id);
      sub = { id: Number(ins.lastInsertRowid) };
    } else {
      q.run("UPDATE submissions SET status = 'draft' WHERE id = ?", sub.id);
    }
    const old = q.get('SELECT id, path FROM submission_photos WHERE submission_id = ? AND item_id = ?', sub.id, item.id);
    if (old) q.run('DELETE FROM submission_photos WHERE id = ?', old.id);
    const dup = q.get('SELECT 1 FROM submission_photos WHERE file_hash = ?', hash) ? 1 : 0;
    const ins = q.run(
      `INSERT INTO submission_photos (submission_id, item_id, item_title, uploader_id, path, file_hash, hash_dup, uploaded_at, ai_status, flags)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      sub.id, item.id, item.title, req.user.id, rel, hash, dup, now,
      aiEnabled ? 'pending' : 'skipped',
      JSON.stringify(computeFlags({ hash_dup: dup }, s, null)),
    );
    return { photoId: Number(ins.lastInsertRowid), oldPath: old?.path };
  });
  removeFile(oldPath);
  enqueueAi(photoId);
  res.json({ photo: photoDto(q.get('SELECT * FROM submission_photos WHERE id = ?', photoId)) });
});

/** Tạo bản nháp nếu chưa có */
function draftSubmission(s, user) {
  const sub = getSubmission(s.id);
  if (sub) return sub;
  q.run("INSERT INTO submissions (session_id, user_id, status) VALUES (?, ?, 'draft')", s.id, user.id);
  return getSubmission(s.id);
}

/** Lưu dấu tích checklist + sự cố (gọi mỗi lần nhân viên tích, để tải lại trang không mất) */
function saveChecks(s, sub, body) {
  const slot = q.get('SELECT * FROM slots WHERE id = ?', s.slot_id);
  const done = new Set((Array.isArray(body?.done) ? body.done : []).map(Number));
  const list = checklistResult(slot, { ...sub, status: 'draft' }).map((c) => ({ ...c, done: done.has(c.id) }));
  const incident = body?.incident === undefined ? sub.incident : String(body.incident || '').trim().slice(0, 500) || null;
  q.run('UPDATE submissions SET checks_json = ?, incident = ? WHERE id = ?', list.length ? JSON.stringify(list) : null, incident, sub.id);
}

r.put('/:code/checklist', (req, res) => {
  const s = loadSession(req, res);
  if (!s) return;
  if (!canEdit(req.user, s, getSubmission(s.id))) return res.status(400).json({ error: 'Phiên này không nhận báo cáo nữa' });
  const sub = draftSubmission(s, req.user);
  saveChecks(s, sub, req.body);
  const slot = q.get('SELECT * FROM slots WHERE id = ?', s.slot_id);
  const now = getSubmission(s.id);
  res.json({ checklist: checklistResult(slot, now), incident: now.incident || '' });
});

// Nộp báo cáo (kèm dấu tích checklist + sự cố nếu gửi lên)
r.post('/:code/submit', (req, res) => {
  const s = loadSession(req, res);
  if (!s) return;
  const hasItems = q.get('SELECT 1 FROM slot_items WHERE slot_id = ?', s.slot_id);
  let sub = getSubmission(s.id);
  if (!sub && hasItems) return res.status(400).json({ error: 'Chưa có ảnh nào' });
  if (!hasItems && !getChecklist(q.get('SELECT * FROM slots WHERE id = ?', s.slot_id)).length) {
    return res.status(400).json({ error: 'Khung này chưa có hạng mục nào' });
  }
  if (!canEdit(req.user, s, sub)) return res.status(400).json({ error: 'Phiên này không nhận báo cáo nữa' });
  const missing = q.all(
    `SELECT i.title FROM slot_items i
     WHERE i.slot_id = ? AND NOT EXISTS (SELECT 1 FROM submission_photos p WHERE p.submission_id = ? AND p.item_id = i.id)`,
    s.slot_id, sub?.id ?? -1,
  );
  if (missing.length) return res.status(400).json({ error: 'Còn thiếu ảnh: ' + missing.map((m) => m.title).join(', ') });
  if (!sub) sub = draftSubmission(s, req.user);
  if (req.body?.done !== undefined || req.body?.incident !== undefined) saveChecks(s, sub, req.body);
  else saveChecks(s, sub, { done: (sub.checks_json ? JSON.parse(sub.checks_json) : []).filter((c) => c.done).map((c) => c.id) });
  const now = new Date();
  q.run(
    `UPDATE submissions SET status = 'pending', user_id = ?, submitted_at = ?, timeliness = ?,
       reviewer_id = NULL, reviewed_at = NULL WHERE id = ?`,
    req.user.id, now.toISOString(), now <= new Date(s.deadline_at) ? 'dung_han' : 'tre', sub.id,
  );
  submissionNotice(sub.id);
  res.json({ ok: true });
});

export default r;
