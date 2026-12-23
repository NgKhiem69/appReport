// Tạo thông báo cho báo cáo ảnh vệ sinh và chốt ca thu ngân.
import { q } from '../../core/db.js';
import { vnDateStr, vnAt } from '../../core/time.js';
import { bookSql } from '../../core/books.js';
import { notify, notifyOnce, markHandled, whenVN, hhmmVN } from './service.js';
import { ensureCashShifts } from '../cash/shifts.js';
import { stockTick } from '../stock/workflow.js';
import { checklistSummary } from '../manage/checklists.js';

const FLAG_VI = {
  ngoai_gio: 'ngoài giờ', sai_ngay: 'sai ngày', khong_dau_thoi_gian: 'không có giờ trên ảnh', khac_vi_tri: 'khác vị trí',
  anh_trung_lap: 'ảnh trùng', chup_tre: 'chụp trễ',
};

function subInfo(subId) {
  return q.get(
    `SELECT sub.*, s.slot_name, s.code, s.branch_id, s.deadline_at, b.name AS branch_name, u.name AS user_name
     FROM submissions sub JOIN sessions s ON s.id = sub.session_id JOIN branches b ON b.id = s.branch_id
     LEFT JOIN users u ON u.id = sub.user_id WHERE sub.id = ?`,
    subId,
  );
}

/** Kết quả AI tóm gọn: "AI đạt" | "Đang chấm AI" | "Ảnh mờ, ngoài giờ" */
function aiSummary(subId) {
  const photos = q.all('SELECT ai_status, ai_verdict, flags, ai_reason FROM submission_photos WHERE submission_id = ?', subId);
  if (photos.some((p) => p.ai_status === 'pending')) return 'Đang chấm AI';
  const done = photos.filter((p) => p.ai_status === 'done');
  if (!done.length) return 'Chờ duyệt';
  const bad = done.filter((p) => p.ai_verdict !== 'dat');
  if (!bad.length) return 'AI đạt';
  const why = new Set();
  for (const p of bad) {
    const flags = JSON.parse(p.flags || '[]').filter((f) => FLAG_VI[f]);
    if (flags.length) flags.forEach((f) => why.add(FLAG_VI[f]));
    else why.add('không giống mẫu');
  }
  return 'AI: ' + [...why].slice(0, 3).join(', ');
}

/** Báo cáo ảnh vừa nộp (resurface) hoặc AI vừa chấm xong (chỉ sửa nội dung) */
export function submissionNotice(subId, { resurface = true } = {}) {
  const s = subInfo(subId);
  if (!s || s.status !== 'pending') return;
  const late = s.timeliness === 'tre' ? 'Muộn · ' : '';
  notify({
    ref: 'sub:' + subId, audience: 'manager', branchId: s.branch_id, category: 've_sinh',
    title: `${s.slot_name} · ${s.branch_name}`,
    body: [late + aiSummary(subId), checklistSummary(s), whenVN(s.submitted_at), s.user_name || ''].filter(Boolean).join(' · '),
    link: '/duyet', needsAction: true, resurface,
  });
}

/** Quản lý duyệt xong: đánh dấu đã xử lý + báo kết quả cho người nộp */
export function reviewNotice(subId) {
  markHandled('sub:' + subId);
  const s = subInfo(subId);
  if (!s?.user_id) return;
  notify({
    ref: 'sub-result:' + subId, audience: 'user:' + s.user_id, branchId: s.branch_id, category: 've_sinh',
    title: s.slot_name, body: s.status === 'approved' ? 'Đạt · quản lý đã duyệt' : `Không đạt: ${s.review_note || ''}`,
    link: '/bao-cao?s=' + s.code,
  });
}

/** Phiếu chốt ca vừa gửi */
export function cashNotice(closing, shift, user, mismatchText, ok) {
  notify({
    ref: 'cash:' + closing.id, audience: 'manager', branchId: shift.branch_id, category: 'thu_ngan',
    title: `${shift.slot_name} · ${shift.branch_name}`,
    body: `${mismatchText} · ${whenVN(new Date().toISOString())} · ${user.name}`,
    link: '/thu-ngan?s=' + shift.code, needsAction: !ok, handled: ok,
  });
}

export function cashFixNotice(closingId, shift, cashierId, manager, note, deadline) {
  markHandled('cash:' + closingId);
  if (!cashierId) return;
  notify({
    ref: 'cash-fix:' + closingId, audience: 'user:' + cashierId, branchId: shift.branch_id, category: 'thu_ngan',
    title: 'Cần sửa ' + shift.slot_name, body: `${manager.name}: ${note} · sửa trước ${whenVN(deadline)}`,
    link: '/thu-ngan?s=' + shift.code,
  });
}

/** Mỗi phút: khung ảnh đang mở → báo vai trò phụ trách; hết giờ chưa nộp → báo quản lý; ca chốt thu ngân mở → báo thu ngân */
export async function notificationTick(now = new Date()) {
  const today = vnDateStr(now);
  const yesterday = vnDateStr(new Date(vnAt(today, '12:00').getTime() - 86400000));
  const iso = now.toISOString();
  const twoHoursAgo = new Date(now.getTime() - 2 * 3600000).toISOString();

  const sessions = q.all(
    `SELECT s.*, b.name AS branch_name, sub.status AS sub_status FROM sessions s
     JOIN branches b ON b.id = s.branch_id LEFT JOIN submissions sub ON sub.session_id = s.id
     WHERE s.date IN (?, ?) AND ((s.opens_at <= ? AND s.closes_at >= ?) OR (s.closes_at < ? AND s.closes_at > ?))`,
    today, yesterday, iso, iso, iso, twoHoursAgo,
  );
  for (const s of sessions) {
    const noReport = !s.sub_status || s.sub_status === 'draft';
    if (new Date(s.closes_at) >= now) {
      notifyOnce({
        ref: 'open:' + s.id, audience: 'role:' + s.role, branchId: s.branch_id, category: 've_sinh',
        title: `${s.slot_name} · ${s.branch_name}`, body: `Đang mở · nhận ảnh đến ${hhmmVN(s.closes_at)}`,
        link: '/bao-cao?s=' + s.code,
      });
    } else if (noReport && !s.quiet) {
      notifyOnce({
        ref: 'miss:' + s.id, audience: 'manager', branchId: s.branch_id, category: 've_sinh',
        title: `${s.slot_name} · ${s.branch_name}`, body: `Quên · không có báo cáo, hết giờ ${hhmmVN(s.closes_at)}`,
        link: '/danh-sach', needsAction: true,
      });
    }
  }

  ensureCashShifts(today);
  const shifts = q.all(
    `SELECT c.*, b.name AS branch_name, cl.status AS closing_status FROM cash_shifts c
     JOIN branches b ON b.id = c.branch_id LEFT JOIN cash_closings cl ON cl.shift_id = c.id
     WHERE c.date IN (?, ?) AND c.opens_at <= ? AND c.closes_at >= ? AND ${bookSql('c.branch_id', 'cash')}`,
    today, yesterday, iso, iso,
  );
  for (const c of shifts) {
    if (c.closing_status && c.closing_status !== 'draft') continue;
    notifyOnce({
      ref: 'cash-open:' + c.id, audience: 'role:cashier', branchId: c.branch_id, category: 'thu_ngan',
      title: `Mời ${c.slot_name.toLowerCase()} · ${c.branch_name}`, body: `Đang mở · hạn ${hhmmVN(c.deadline_at)}`,
      link: '/thu-ngan?s=' + c.code,
    });
  }

  await stockTick(now);
}
