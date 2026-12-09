import { q } from '../../core/db.js';
import { groupTemplate } from './shared-items.js';

// 4 ca làm của pha chế, phục vụ
export const SHIFTS = [
  ['00:00', '06:00'],
  ['06:00', '12:00'],
  ['12:00', '18:00'],
  ['18:00', '24:00'],
];

// Khung nhận ảnh dài 15 phút: đầu ca từ giờ vào ca (6h00–6h15), cuối ca trước giờ ra ca (11h45–12h00)
export const WINDOW_MIN = 15;
// Sau khung vẫn cho gửi lên thêm (mạng chậm); đạt hay không xét theo giờ in trên ảnh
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

/** 8 khung cho 1 vai trò: đầu ca + cuối ca của 4 ca, mỗi khung nhận ảnh 15 phút */
export function shiftSlotDefs(role) {
  const out = [];
  for (const [a, b] of SHIFTS) {
    out.push({ name: `${ROLE_VI[role]} đầu ca ${label(a, b)}`, start_time: a, cash_close: 0 });
    // Thu ngân cuối ca: kèm form chốt ca (tiền + sổ đồ khô)
    out.push({ name: `${ROLE_VI[role]} cuối ca ${label(a, b)}`, start_time: fromMin(toMin(b) - WINDOW_MIN), cash_close: role === 'cashier' ? 1 : 0 });
  }
  return out.map((d) => ({ ...d, role, deadline_min: WINDOW_MIN, late_min: LATE_MIN, item_group: role }));
}

/** Tạo các khung theo ca cho chi nhánh (bỏ qua khung trùng tên đã có).
 *  8 khung cùng vai trò dùng chung hạng mục + ảnh mẫu: khung mới chép hạng mục từ khung cùng nhóm đã có. */
export function createShiftSlots(branchId, role, createdBy) {
  let created = 0;
  for (const d of shiftSlotDefs(role)) {
    if (q.get('SELECT 1 FROM slots WHERE branch_id = ? AND name = ? AND active = 1', branchId, d.name)) continue;
    const r = q.run(
      'INSERT INTO slots (branch_id, name, role, start_time, deadline_min, late_min, cash_close, item_group, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      branchId, d.name, role, d.start_time, d.deadline_min, d.late_min, d.cash_close, d.item_group, createdBy,
    );
    const slotId = Number(r.lastInsertRowid);
    const tpl = groupTemplate(branchId, d.item_group, slotId);
    const items = tpl.length ? tpl : (DEFAULT_ITEMS[role] || []).map((title, i) => ({ title, position: i + 1 }));
    for (const it of items) {
      q.run(
        'INSERT INTO slot_items (slot_id, position, title, criteria, sample_path, sample_owner_id) VALUES (?, ?, ?, ?, ?, ?)',
        slotId, it.position, it.title, it.criteria ?? null, it.sample_path ?? null, it.sample_owner_id ?? null,
      );
    }
    created++;
  }
  if (role === 'cashier') ensureDryItems(branchId);
  return created;
}

/** Chuyển dữ liệu cũ: khung đầu ca từng mở trước 15 phút (5h45) → mở đúng giờ vào ca (6h00);
 *  gắn nhóm dùng chung cho khung tạo từ "Tạo 4 ca". Chạy nhiều lần không sao. Trả về các khung đã đổi. */
export function migrateShiftSlots() {
  const rx = /^(Pha chế|Phục vụ|Thu ngân) (đầu|cuối) ca (\d\d)h-(\d\d)h$/;
  const changed = [];
  for (const s of q.all('SELECT * FROM slots WHERE item_group IS NULL')) {
    const m = rx.exec(s.name);
    if (!m || ROLE_VI[s.role] !== m[1]) continue;
    const a = `${m[3]}:00`;
    const b = `${m[4] === '24' ? '00' : m[4]}:00`;
    const start = m[2] === 'đầu' ? a : fromMin(toMin(b) - WINDOW_MIN);
    q.run('UPDATE slots SET item_group = ?, start_time = ?, deadline_min = ? WHERE id = ?', s.role, start, WINDOW_MIN, s.id);
    changed.push(s.id);
  }
  return changed;
}

/** Mật khẩu mặc định = 4 số cuối số điện thoại */
export const defaultPin = (phone) => String(phone).replace(/\D/g, '').slice(-4);
