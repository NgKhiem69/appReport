// Xin sửa sổ: sổ đã khóa với nhân viên (quản lý đã xác nhận, hoặc ngày cũ) → nhân viên ghi lý do gửi quản lý,
// quản lý duyệt thì đúng người đó được sửa trong số giờ cho phép. Mọi lần sửa vẫn được ghi lịch sử và báo chung.
import { q } from '../../core/db.js';
import { notify, markHandled, whenVN } from '../notifications/service.js';
import { sheetDto } from './service.js';
import { path, title } from './workflow.js';

const now = () => new Date().toISOString();

/** Người này đang được duyệt sửa sổ này (còn hạn)? */
export const approvedFor = (sheetId, userId, at = new Date()) =>
  !!q.get(
    "SELECT 1 FROM stock_edit_requests WHERE sheet_id = ? AND user_id = ? AND status = 'approved' AND until > ?",
    sheetId, userId, at.toISOString(),
  );

const dto = (r) =>
  r && {
    id: r.id, status: r.status, reason: r.reason, user_name: r.user_name, created_at: r.created_at,
    decider_name: r.decider_name, decided_at: r.decided_at, decide_note: r.decide_note, until: r.until,
  };

const SELECT = `SELECT r.*, u.name AS user_name, m.name AS decider_name FROM stock_edit_requests r
  JOIN users u ON u.id = r.user_id LEFT JOIN users m ON m.id = r.decided_by`;

/** Đơn gần nhất của người này cho sổ này */
export const myRequest = (sheetId, userId) =>
  dto(q.get(`${SELECT} WHERE r.sheet_id = ? AND r.user_id = ? ORDER BY r.id DESC LIMIT 1`, sheetId, userId));

/** Đơn đang chờ duyệt của sổ (cho quản lý) */
export const pendingRequests = (sheetId) =>
  q.all(`${SELECT} WHERE r.sheet_id = ? AND r.status = 'pending' ORDER BY r.id`, sheetId).map(dto);

export function createRequest(sheet, user, reason) {
  if (q.get("SELECT 1 FROM stock_edit_requests WHERE sheet_id = ? AND user_id = ? AND status = 'pending'", sheet.id, user.id)) {
    throw new Error('Bạn đã gửi đơn, đang chờ quản lý duyệt');
  }
  const id = Number(
    q.run('INSERT INTO stock_edit_requests (sheet_id, user_id, reason, created_at) VALUES (?, ?, ?, ?)', sheet.id, user.id, reason, now()).lastInsertRowid,
  );
  const s = sheetDto(sheet);
  notify({
    ref: 'stock-req:' + id, audience: 'manager', branchId: sheet.branch_id, category: 'so_ton',
    title: 'Xin sửa ' + title(s), body: `${user.name}: ${reason}`, link: path(s), needsAction: true,
  });
  return id;
}

/** Quản lý duyệt / từ chối. Duyệt: được sửa trong `hours` giờ; sổ đã xác nhận quay về "đã gửi" để xác nhận lại. */
export function decideRequest(req, manager, approve, note, hours) {
  const h = Math.min(48, Math.max(1, Number(hours) || 2));
  const until = approve ? new Date(Date.now() + h * 3600000).toISOString() : null;
  q.run(
    'UPDATE stock_edit_requests SET status = ?, decided_by = ?, decided_at = ?, decide_note = ?, until = ? WHERE id = ?',
    approve ? 'approved' : 'rejected', manager.id, now(), note, until, req.id,
  );
  const sheet = q.get('SELECT * FROM stock_sheets WHERE id = ?', req.sheet_id);
  if (approve && sheet.status === 'confirmed') {
    q.run("UPDATE stock_sheets SET status = 'submitted', confirmed_by = NULL, confirmed_at = NULL WHERE id = ?", sheet.id);
  }
  markHandled('stock-req:' + req.id);
  const s = sheetDto(sheet);
  notify({
    ref: 'stock-req-done:' + req.id, audience: 'user:' + req.user_id, branchId: sheet.branch_id, category: 'so_ton',
    title: (approve ? 'Được sửa ' : 'Không được sửa ') + title(s),
    body: approve ? `${manager.name} đã duyệt · sửa trước ${whenVN(until)}${note ? ' · ' + note : ''}` : `${manager.name}: ${note || 'từ chối'}`,
    link: path(s),
  });
}
