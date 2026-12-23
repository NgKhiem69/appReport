// Ca chốt của thu ngân: 4 ca mỗi ngày, mỗi chi nhánh – riêng biệt với khung ảnh vệ sinh
import crypto from 'node:crypto';
import { q } from '../../core/db.js';
import { vnAt, addMinutes } from '../../core/time.js';
import { SHIFTS, shiftLabel } from '../manage/shifts.js';

// Mở form 30 phút trước khi hết ca, hạn gửi 30 phút sau hết ca, gửi trễ được thêm 30 phút
export const CASH_OPEN_BEFORE = 30;
export const CASH_DEADLINE_AFTER = 30;
export const CASH_LATE = 30;

const newCode = () => crypto.randomBytes(6).toString('base64url');

export function cashShiftTimes(date, shiftNo) {
  const [, b] = SHIFTS[shiftNo];
  const end = addMinutes(vnAt(date, '00:00'), Number(b.slice(0, 2)) * 60 + Number(b.slice(3)));
  const deadline = addMinutes(end, CASH_DEADLINE_AFTER);
  return {
    opens_at: addMinutes(end, -CASH_OPEN_BEFORE).toISOString(),
    deadline_at: deadline.toISOString(),
    closes_at: addMinutes(deadline, CASH_LATE).toISOString(),
  };
}

/** Tạo 4 ca chốt trong ngày cho mọi chi nhánh đang dùng thu ngân (bỏ qua nếu đã có) */
export function ensureCashShifts(date) {
  for (const { id } of q.all('SELECT id FROM branches WHERE book_cash = 1')) {
    SHIFTS.forEach(([a, b], i) => {
      const t = cashShiftTimes(date, i);
      q.run(
        `INSERT OR IGNORE INTO cash_shifts (branch_id, date, shift_no, code, slot_name, opens_at, deadline_at, closes_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        id, date, i, newCode(), 'Chốt ca ' + shiftLabel(a, b), t.opens_at, t.deadline_at, t.closes_at,
      );
    });
  }
}
