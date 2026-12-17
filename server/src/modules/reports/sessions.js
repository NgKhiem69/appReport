// Phiên báo cáo: tạo phiên mỗi ngày từ khung (giờ mở, hạn gửi, trễ), trạng thái chưa mở / đang mở / hết giờ
import crypto from 'node:crypto';
import { q } from '../../core/db.js';
import { PUBLIC_URL } from '../../core/config.js';
import { vnAt, addMinutes, vnWeekday } from '../../core/time.js';

const newCode = () => crypto.randomBytes(6).toString('base64url');

export function sessionTimes(slot, date) {
  const opens = vnAt(date, slot.start_time);
  const deadline = addMinutes(opens, slot.deadline_min);
  const closes = addMinutes(deadline, slot.late_min);
  return { opens_at: opens.toISOString(), deadline_at: deadline.toISOString(), closes_at: closes.toISOString() };
}

/** Tạo phiên cho mọi khung đang bật có lịch trong ngày (bỏ qua nếu đã có) */
export function ensureSessionsForDate(date) {
  const wd = String(vnWeekday(date));
  const slots = q.all('SELECT * FROM slots WHERE active = 1');
  for (const s of slots) {
    if (!s.weekdays.includes(wd)) continue;
    const t = sessionTimes(s, date);
    q.run(
      `INSERT OR IGNORE INTO sessions (slot_id, branch_id, date, code, slot_name, role, opens_at, deadline_at, closes_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      s.id, s.branch_id, date, newCode(), s.name, s.role, t.opens_at, t.deadline_at, t.closes_at,
    );
  }
}

/** Khi sửa khung: cập nhật các phiên từ hôm nay trở đi (giữ nguyên mã link) */
export function syncSlotSessions(slot, fromDate) {
  const rows = q.all('SELECT id, date FROM sessions WHERE slot_id = ? AND date >= ?', slot.id, fromDate);
  for (const r of rows) {
    const t = sessionTimes(slot, r.date);
    q.run(
      'UPDATE sessions SET slot_name = ?, role = ?, opens_at = ?, deadline_at = ?, closes_at = ? WHERE id = ?',
      slot.name, slot.role, t.opens_at, t.deadline_at, t.closes_at, r.id,
    );
  }
  // Phiên không còn nằm trong lịch và chưa ai nộp thì bỏ
  for (const r of rows) {
    const off = !slot.active || !slot.weekdays.includes(String(vnWeekday(r.date)));
    if (off && !q.get('SELECT 1 FROM submissions WHERE session_id = ?', r.id)) {
      q.run('DELETE FROM sessions WHERE id = ?', r.id);
    }
  }
}

export function sessionState(s, now = new Date()) {
  if (now < new Date(s.opens_at)) return 'chua_mo';
  if (now <= new Date(s.deadline_at)) return 'dang_mo';
  if (now <= new Date(s.closes_at)) return 'tre';
  return 'het_gio';
}

export const sessionLink = (code) => `${PUBLIC_URL}/bao-cao?s=${code}`;
