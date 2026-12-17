// Cờ cảnh báo ảnh nộp (ngoài giờ, trùng ảnh cũ, không giống mẫu…), hàng đợi chạy AI, kết luận đạt / không đạt
import { q } from '../../core/db.js';
import { aiEnabled, comparePhotos } from './ai.js';
import { absPath } from '../../core/images.js';
import { parseVnDate, parseHHmm, vnAt, vnDateStr } from '../../core/time.js';
import { submissionNotice } from '../notifications/events.js';
import { AI_PASS_SCORE } from '../../core/config.js';

// Cờ làm ảnh không đạt dù giống ảnh mẫu
const FAIL_FLAGS = ['khong_dau_thoi_gian', 'sai_ngay', 'ngoai_gio', 'khac_vi_tri'];

/** Đạt khi giống ảnh mẫu từ AI_PASS_SCORE% và giờ in trên ảnh nằm trong giờ nhận (chụp trễ vẫn đạt, chỉ đánh dấu) */
export function decideVerdict(ai, flags) {
  return ai.score >= AI_PASS_SCORE && !flags.some((f) => FAIL_FLAGS.includes(f)) ? 'dat' : 'xem_lai';
}

/** Các cờ cảnh báo gian lận / sai sót, tính từ ảnh + kết quả AI */
export function computeFlags(photo, session, ai) {
  const flags = [];
  if (photo.hash_dup) flags.push('anh_trung_lap');
  if (!ai) return flags;
  const st = ai.stamp || {};
  if (!st.has_stamp) {
    flags.push('khong_dau_thoi_gian');
  } else {
    // Giờ in trên ảnh: từ lúc mở khung (15 phút trước giờ đổi ca) đến hết giờ nhận trễ (15 phút sau).
    // Vd ca 6h-12h đầu ca: 5h45–6h00 đúng giờ, 6h00–6h15 chụp trễ (vẫn nhận). Khung có thể vắt qua nửa đêm.
    const earliest = new Date(session.opens_at);
    const latest = new Date(session.closes_at);
    const due = new Date(session.deadline_at);
    const d = parseVnDate(st.date);
    const t = parseHHmm(st.time);
    if (d && d !== vnDateStr(earliest) && d !== vnDateStr(latest)) {
      flags.push('sai_ngay');
    } else if (d && t) {
      const at = vnAt(d, t);
      if (at < earliest || at > latest) flags.push('ngoai_gio');
      else if (at > due) flags.push('chup_tre');
    }
    const code = String(st.code || '').trim();
    if (code && q.get('SELECT 1 FROM submission_photos WHERE stamp_code = ? AND id != ?', code, photo.id)) {
      flags.push('trung_ma_anh');
    }
  }
  if (ai.same_place === false) flags.push('khac_vi_tri');
  return flags;
}

// ---- Hàng đợi AI: chạy lần lượt để không vượt giới hạn gói miễn phí ----
const queue = [];
let running = false;

export function enqueueAi(photoId) {
  if (!aiEnabled) return;
  if (!queue.includes(photoId)) queue.push(photoId);
  pump();
}

async function pump() {
  if (running) return;
  running = true;
  while (queue.length) {
    const id = queue.shift();
    try {
      await analyze(id);
    } catch (e) {
      console.error('[AI] lỗi ảnh', id, e?.message || e);
      q.run("UPDATE submission_photos SET ai_status = 'error', ai_reason = ? WHERE id = ?", String(e?.message || e).slice(0, 300), id);
    }
  }
  running = false;
}

async function analyze(id) {
  const p = q.get(
    `SELECT p.*, i.sample_path, i.criteria, s.date, s.opens_at, s.deadline_at, s.closes_at
     FROM submission_photos p
     JOIN submissions sub ON sub.id = p.submission_id
     JOIN sessions s ON s.id = sub.session_id
     LEFT JOIN slot_items i ON i.id = p.item_id
     WHERE p.id = ?`,
    id,
  );
  if (!p || !p.path) return;
  const ai = await comparePhotos({
    samplePath: p.sample_path ? absPath(p.sample_path) : null,
    photoPath: absPath(p.path),
    title: p.item_title,
    criteria: p.criteria,
  });
  // Ảnh có thể đã bị thay trong lúc chờ AI
  const still = q.get('SELECT path FROM submission_photos WHERE id = ?', id);
  if (!still || still.path !== p.path) return;
  const code = String(ai.stamp?.code || '').trim() || null;
  q.run('UPDATE submission_photos SET stamp_code = ? WHERE id = ?', code, id);
  const flags = computeFlags(p, p, ai);
  const verdict = decideVerdict(ai, flags);
  q.run(
    `UPDATE submission_photos SET ai_status = 'done', ai_score = ?, ai_verdict = ?, ai_reason = ?, stamp_json = ?, flags = ? WHERE id = ?`,
    ai.score, verdict, ai.reason, JSON.stringify(ai.stamp || {}), JSON.stringify(flags), id,
  );
  submissionNotice(p.submission_id, { resurface: false });
}

export function resumePendingAi() {
  if (!aiEnabled) return;
  for (const r of q.all("SELECT id FROM submission_photos WHERE ai_status = 'pending' AND path IS NOT NULL")) enqueueAi(r.id);
}
