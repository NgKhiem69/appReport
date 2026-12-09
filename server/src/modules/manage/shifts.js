import { q } from '../../core/db.js';

// 4 ca làm của pha chế, phục vụ
export const SHIFTS = [
  ['00:00', '06:00'],
  ['06:00', '12:00'],
  ['12:00', '18:00'],
  ['18:00', '24:00'],
];

// Gửi ảnh trước giờ đầu/cuối ca bao nhiêu phút
export const LEAD_MIN = 15;
export const LATE_MIN = 30;

const ROLE_VI = { barista: 'Pha chế', server: 'Phục vụ', cashier: 'Thu ngân' };

// Sổ đồ khô mặc định cho chi nhánh mới (quản lý sửa được)
export const DEFAULT_DRY_ITEMS = [
  'Hạt hướng dương', 'Hạt dưa', 'Khô bò', 'Rong biển cuộn', 'Rong biển sấy ăn liền', 'Bánh tráng trộn', 'Bắp rang Bơ',
  'Snack', 'Coca', 'Sting', 'Bò Húc', 'Tiger', 'Bia Heineken lon', 'Corona', 'Croissant Hạnh Nhân', 'Painau Socola',
  'Mỳ xốp nhiều lớp',
];

export function ensureDryItems(branchId) {
  if (q.get('SELECT 1 FROM dry_items WHERE branch_id = ? LIMIT 1', branchId)) return 0;
  DEFAULT_DRY_ITEMS.forEach((n, i) => q.run('INSERT INTO dry_items (branch_id, name, position) VALUES (?, ?, ?)', branchId, n, i + 1));
  return DEFAULT_DRY_ITEMS.length;
}

export const DEFAULT_ITEMS = {
  barista: ['Quầy bar', 'Quầy bar bàn inox', 'Bồn rửa', 'Tủ mát', 'Dụng cụ lọc'],
  server: ['Bàn ghế khu trong', 'Bàn ghế khu ngoài', 'Nhà vệ sinh'],
  cashier: ['Quầy thu ngân', 'Hộc tủ'],
};

const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const fromMin = (m) => {
  const t = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};
const label = (a, b) => `${a.slice(0, 2)}h-${b.slice(0, 2)}h`;

/** 8 khung cho 1 vai trò: đầu ca + cuối ca của 4 ca, mở trước 15 phút, hạn đúng giờ đầu/cuối ca */
export function shiftSlotDefs(role) {
  const out = [];
  for (const [a, b] of SHIFTS) {
    out.push({ name: `${ROLE_VI[role]} đầu ca ${label(a, b)}`, start_time: fromMin(toMin(a) - LEAD_MIN), cash_close: 0 });
    // Thu ngân cuối ca: kèm form chốt ca (tiền + sổ đồ khô)
    out.push({ name: `${ROLE_VI[role]} cuối ca ${label(a, b)}`, start_time: fromMin(toMin(b) - LEAD_MIN), cash_close: role === 'cashier' ? 1 : 0 });
  }
  return out.map((d) => ({ ...d, role, deadline_min: LEAD_MIN, late_min: LATE_MIN }));
}

/** Tạo các khung theo ca cho chi nhánh (bỏ qua khung trùng tên đã có), kèm hạng mục mặc định */
export function createShiftSlots(branchId, role, createdBy) {
  let created = 0;
  for (const d of shiftSlotDefs(role)) {
    if (q.get('SELECT 1 FROM slots WHERE branch_id = ? AND name = ? AND active = 1', branchId, d.name)) continue;
    const r = q.run(
      'INSERT INTO slots (branch_id, name, role, start_time, deadline_min, late_min, cash_close, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      branchId, d.name, role, d.start_time, d.deadline_min, d.late_min, d.cash_close, createdBy,
    );
    (DEFAULT_ITEMS[role] || []).forEach((title, i) =>
      q.run('INSERT INTO slot_items (slot_id, position, title) VALUES (?, ?, ?)', Number(r.lastInsertRowid), i + 1, title),
    );
    created++;
  }
  if (role === 'cashier') ensureDryItems(branchId);
  return created;
}

/** Mật khẩu mặc định = 4 số cuối số điện thoại */
export const defaultPin = (phone) => String(phone).replace(/\D/g, '').slice(-4);
