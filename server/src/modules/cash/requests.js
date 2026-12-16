// Xin sửa chốt ca: phiếu đã gửi / đã xác nhận / hết giờ thì thu ngân không sửa được → ghi lý do gửi quản lý.
// Quản lý duyệt → phiếu mở lại cho sửa trong số giờ cho phép (gửi lại như bình thường); từ chối → báo lại lý do.
import { q } from '../../core/db.js';
import { notify, markHandled, whenVN } from '../notifications/service.js';

const now = () => new Date().toISOString();
const SELECT = `SELECT r.*, u.name AS user_name, m.name AS decider_name FROM cash_edit_requests r
  JOIN users u ON u.id = r.user_id LEFT JOIN users m ON m.id = r.decided_by`;
const dto = (r) =>
  r && {
    id: r.id, status: r.status, reason: r.reason, user_name: r.user_name, created_at: r.created_at,
    decider_name: r.decider_name, decided_at: r.decided_at, decide_note: r.decide_note, until: r.until,
  };

/** Phiếu chốt của ca (tạo bản trống nếu ca hết giờ mà chưa ai nhập – để vẫn xin sửa được) */
export function closingRow(s, user) {
  let c = q.get('SELECT * FROM cash_closings WHERE shift_id = ?', s.id);
  if (!c) {
    q.run('INSERT INTO cash_closings (shift_id, branch_id, user_id, updated_at) VALUES (?, ?, ?, ?)', s.id, s.branch_id, user.id, now());
    c = q.get('SELECT * FROM cash_closings WHERE shift_id = ?', s.id);
  }
  return c;
}

export const myRequest = (closingId, userId) =>
  closingId ? dto(q.get(`${SELECT} WHERE r.closing_id = ? AND r.user_id = ? ORDER BY r.id DESC LIMIT 1`, closingId, userId)) : null;

export const pendingRequests = (closingId) =>
  closingId ? q.all(`${SELECT} WHERE r.closing_id = ? AND r.status = 'pending' ORDER BY r.id`, closingId).map(dto) : [];

export function createRequest(s, user, reason) {
  const c = closingRow(s, user);
  if (q.get("SELECT 1 FROM cash_edit_requests WHERE closing_id = ? AND user_id = ? AND status = 'pending'", c.id, user.id)) {
    throw new Error('Bạn đã gửi đơn, đang chờ quản lý duyệt');
  }
  const id = Number(
    q.run('INSERT INTO cash_edit_requests (closing_id, user_id, reason, created_at) VALUES (?, ?, ?, ?)', c.id, user.id, reason, now()).lastInsertRowid,
  );
  notify({
    ref: 'cash-req:' + id, audience: 'manager', branchId: s.branch_id, category: 'thu_ngan',
    title: `Xin sửa ${s.slot_name} · ${s.branch_name}`, body: `${user.name}: ${reason}`, link: '/thu-ngan?s=' + s.code, needsAction: true,
  });
  return id;
}

/** Quản lý duyệt / từ chối. Duyệt: phiếu về nháp, thu ngân sửa được đến hạn rồi gửi lại. */
export function decideRequest(req, manager, approve, note, hours) {
  const h = Math.min(48, Math.max(1, Number(hours) || 2));
  const until = approve ? new Date(Date.now() + h * 3600000).toISOString() : null;
  q.run(
    'UPDATE cash_edit_requests SET status = ?, decided_by = ?, decided_at = ?, decide_note = ?, until = ? WHERE id = ?',
    approve ? 'approved' : 'rejected', manager.id, now(), note, until, req.id,
  );
  const c = q.get('SELECT * FROM cash_closings WHERE id = ?', req.closing_id);
  const s = q.get('SELECT * FROM cash_shifts WHERE id = ?', c.shift_id);
  if (approve) {
    q.run(
      `UPDATE cash_closings SET status = 'draft', confirmed_by = NULL, confirmed_at = NULL, stock_match = NULL,
         fix_deadline = ?, fix_requested_by = ?, confirm_note = ? WHERE id = ?`,
      until, manager.id, `đã duyệt đơn xin sửa (${req.reason})${note ? ' – ' + note : ''}`, c.id,
    );
    markHandled('cash:' + c.id);
  }
  markHandled('cash-req:' + req.id);
  notify({
    ref: 'cash-req-done:' + req.id, audience: 'user:' + req.user_id, branchId: s.branch_id, category: 'thu_ngan',
    title: (approve ? 'Được sửa ' : 'Không được sửa ') + s.slot_name,
    body: approve ? `${manager.name} đã duyệt · sửa và gửi lại trước ${whenVN(until)}${note ? ' · ' + note : ''}` : `${manager.name}: ${note || 'từ chối'}`,
    link: '/thu-ngan?s=' + s.code,
  });
}
