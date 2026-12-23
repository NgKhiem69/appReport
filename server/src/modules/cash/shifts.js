// Ca chốt của thu ngân: mỗi ca làm của chi nhánh có 1 lần chốt – riêng biệt với khung ảnh vệ sinh
import crypto from 'node:crypto';
import { q } from '../../core/db.js';
import { vnAt, vnDateStr, addMinutes } from '../../core/time.js';
import { dropNotices } from '../notifications/service.js';
import { branchShifts, shiftLabel, toMin } from '../manage/shifts.js';

// Mở form 30 phút trước khi hết ca, hạn gửi 30 phút sau hết ca, gửi trễ được thêm 30 phút
export const CASH_OPEN_BEFORE = 30;
export const CASH_DEADLINE_AFTER = 30;
export const CASH_LATE = 30;

const newCode = () => crypto.randomBytes(6).toString('base64url');
export const cashShiftName = (s) => 'Chốt ca ' + shiftLabel(s.start, s.end);

/** Ca qua đêm (vd 22h-06h) thuộc ngày tan ca. Tan ca lúc 00:00 tính là 24h của ngày đó */
export function cashShiftTimes(date, shift) {
  const end = addMinutes(vnAt(date, '00:00'), toMin(shift.end) || 1440);
  const deadline = addMinutes(end, CASH_DEADLINE_AFTER);
  return {
    opens_at: addMinutes(end, -CASH_OPEN_BEFORE).toISOString(),
    deadline_at: deadline.toISOString(),
    closes_at: addMinutes(deadline, CASH_LATE).toISOString(),
  };
}

/** Tạo các ca chốt trong ngày cho mọi chi nhánh đang dùng thu ngân (bỏ qua nếu đã có) */
export function ensureCashShifts(date) {
  const past = date < vnDateStr();
  for (const { id } of q.all('SELECT id FROM branches WHERE book_cash = 1')) {
    // Ngày cũ đã có ca thì để nguyên: giờ ca có thể đã đổi sau ngày đó
    if (past && q.get('SELECT 1 FROM cash_shifts WHERE branch_id = ? AND date = ?', id, date)) continue;
    for (const s of branchShifts(id)) {
      const t = cashShiftTimes(date, s);
      q.run(
        `INSERT OR IGNORE INTO cash_shifts (branch_id, date, shift_no, code, slot_name, opens_at, deadline_at, closes_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        id, date, s.no, newCode(), cashShiftName(s), t.opens_at, t.deadline_at, t.closes_at,
      );
    }
  }
}

/** Chi nhánh vừa đổi ca: sửa ca chốt của ngày đó theo giờ mới. Ca đã gửi phiếu, hoặc đã bỏ mà đang ghi dở, thì giữ nguyên */
export function syncCashShifts(branchId, date) {
  const shifts = branchShifts(branchId);
  const rows = q.all('SELECT cs.*, c.status FROM cash_shifts cs LEFT JOIN cash_closings c ON c.shift_id = cs.id WHERE cs.branch_id = ? AND cs.date = ?', branchId, date);
  for (const row of rows) {
    if (row.status && row.status !== 'draft') continue;
    const s = shifts.find((x) => x.no === row.shift_no);
    if (s) {
      const t = cashShiftTimes(date, s);
      q.run('UPDATE cash_shifts SET slot_name = ?, opens_at = ?, deadline_at = ?, closes_at = ? WHERE id = ?', cashShiftName(s), t.opens_at, t.deadline_at, t.closes_at, row.id);
    } else if (!row.status) {
      q.run('DELETE FROM cash_shifts WHERE id = ?', row.id);
      dropNotices('cash-open:' + row.id);
    }
  }
}
