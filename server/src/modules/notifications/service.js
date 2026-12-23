// Chuông thông báo: tạo / cập nhật thông báo và lọc theo người xem.
// Nhân viên chỉ thấy việc của vai trò mình (audience 'role:…') và việc của chính mình ('user:…').
// Quản lý thấy thông báo dành cho quản lý ('manager'): lỗi, sai sót, chờ duyệt.
import { q } from '../../core/db.js';
import { isAdmin, isManager } from '../../core/auth.js';
import { bookSql } from '../../core/books.js';

const KEEP_DAYS = 3;

/**
 * Tạo hoặc cập nhật thông báo (khóa: ref + audience).
 * resurface: đưa lên đầu và coi như chưa xem lại (mặc định true); false = chỉ sửa nội dung.
 */
export function notify({ ref, audience, branchId = null, category, title, body = null, link = null, needsAction = false, handled = false, resurface = true }) {
  const old = q.get('SELECT id FROM notifications WHERE ref = ? AND audience = ?', ref, audience);
  const now = new Date().toISOString();
  if (!old) {
    q.run(
      `INSERT INTO notifications (ref, audience, branch_id, category, title, body, link, needs_action, handled, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ref, audience, branchId, category, title, body, link, needsAction ? 1 : 0, handled ? 1 : 0, now,
    );
    return;
  }
  if (resurface) {
    q.run(
      'UPDATE notifications SET title = ?, body = ?, link = ?, needs_action = ?, handled = ?, created_at = ? WHERE id = ?',
      title, body, link, needsAction ? 1 : 0, handled ? 1 : 0, now, old.id,
    );
    q.run('DELETE FROM notification_seen WHERE notification_id = ?', old.id);
  } else {
    q.run('UPDATE notifications SET title = ?, body = ?, link = ? WHERE id = ?', title, body, link, old.id);
  }
}

/** Chỉ tạo nếu chưa có (vd "khung đang mở") */
export function notifyOnce(n) {
  if (q.get('SELECT 1 FROM notifications WHERE ref = ? AND audience = ?', n.ref, n.audience)) return;
  notify(n);
}

/** Quản lý đã xử lý xong (duyệt, xác nhận…) */
export const markHandled = (ref) => q.run('UPDATE notifications SET handled = 1 WHERE ref = ?', ref);

// Thông báo của sổ đã tắt thì ẩn, nhận ra bằng trang mà nó dẫn tới
const BOOK_LINKS = { bar: '/so-ton-bar', quay: '/so-ton-quay', cash: '/thu-ngan' };
const bookIsOn = Object.entries(BOOK_LINKS)
  .map(([key, page]) => `AND (n.link IS NULL OR n.link NOT LIKE '${page}%' OR n.branch_id IS NULL OR ${bookSql('n.branch_id', key)})`)
  .join(' ');

function visibleWhere(user) {
  const aud = [`'user:${Number(user.id)}'`];
  if (isManager(user)) aud.push("'manager'");
  for (const r of user.roles) if (/^[a-z]+$/.test(r)) aud.push(`'role:${r}'`);
  const branch = isAdmin(user) ? '' : `AND (n.branch_id IS NULL OR n.branch_id = ${Number(user.branch_id ?? -1)})`;
  return `n.audience IN (${aud.join(',')}) ${branch} ${bookIsOn} AND n.created_at > ?`;
}

export function listFor(user, { unseenOnly = false, limit = 80 } = {}) {
  const since = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString();
  const rows = q.all(
    `SELECT n.*, s.seen_at FROM notifications n
     LEFT JOIN notification_seen s ON s.notification_id = n.id AND s.user_id = ?
     WHERE ${visibleWhere(user)} AND COALESCE(s.cleared, 0) = 0 ${unseenOnly ? 'AND s.seen_at IS NULL' : ''}
     ORDER BY n.created_at DESC, n.id DESC LIMIT ?`,
    user.id, since, limit,
  );
  const unseen = q.get(
    `SELECT COUNT(*) AS n FROM notifications n
     LEFT JOIN notification_seen s ON s.notification_id = n.id AND s.user_id = ?
     WHERE ${visibleWhere(user)} AND s.seen_at IS NULL`,
    user.id, since,
  ).n;
  return {
    unseen,
    items: rows.map((n) => ({
      id: n.id,
      category: n.category,
      title: n.title,
      body: n.body,
      link: n.link,
      needs_action: !!n.needs_action,
      handled: !!n.handled,
      seen: !!n.seen_at,
      created_at: n.created_at,
    })),
  };
}

/**
 * Xóa khỏi chuông của riêng người này (người khác vẫn thấy). ids cụ thể, hoặc tất cả.
 * Nếu sau đó thông báo có cập nhật quan trọng (notify resurface) thì hiện lại.
 */
export function clearFor(user, ids) {
  const now = new Date().toISOString();
  const list = ids ? ids.map(Number).filter(Boolean) : listFor(user, { limit: 1000 }).items.map((n) => n.id);
  for (const id of list) {
    q.run(
      `INSERT INTO notification_seen (notification_id, user_id, seen_at, cleared) VALUES (?, ?, ?, 1)
       ON CONFLICT (notification_id, user_id) DO UPDATE SET cleared = 1`,
      id, user.id, now,
    );
  }
  return list.length;
}

/** Đánh dấu đã xem: ids cụ thể, hoặc tất cả thông báo đang thấy */
export function markSeen(user, ids) {
  const now = new Date().toISOString();
  const list = ids ? ids.map(Number).filter(Boolean) : listFor(user, { unseenOnly: true, limit: 1000 }).items.map((n) => n.id);
  for (const id of list) {
    q.run('INSERT OR IGNORE INTO notification_seen (notification_id, user_id, seen_at) VALUES (?, ?, ?)', id, user.id, now);
  }
  return list.length;
}

// Định dạng giờ cho nội dung thông báo: "11:45 14/12"
export const whenVN = (iso) => {
  const d = new Date(iso);
  const t = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' });
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
  const day = ymd.slice(8, 10) + '/' + ymd.slice(5, 7);
  return `${t} ${day}`;
};
export const hhmmVN = (iso) =>
  new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' });
export const ddmm = (date) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** Xóa thông báo của việc không còn nữa (theo ref), để việc mới trùng số id vẫn được báo */
export function dropNotices(...refs) {
  for (const ref of refs) {
    q.run('DELETE FROM notification_seen WHERE notification_id IN (SELECT id FROM notifications WHERE ref = ?)', ref);
    q.run('DELETE FROM notifications WHERE ref = ?', ref);
  }
}
