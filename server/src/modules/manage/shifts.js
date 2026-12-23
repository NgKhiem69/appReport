// Ca làm mặc định và ca của từng chi nhánh, hạng mục ảnh mặc định, tạo nhóm khung cho mọi ca, danh mục đồ khô mặc định
import { q } from '../../core/db.js';
import crypto from 'node:crypto';

// Khung chụp mặc định dài 15 phút, hết giờ là khóa
export const WINDOW_MIN = 15;
export const MOMENTS = ['dau', 'giua', 'cuoi'];
export const MOMENT_VI = { dau: 'đầu ca', giua: 'giữa ca', cuoi: 'cuối ca' };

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

export const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const fromMin = (m) => {
  const t = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};
// 06:00, 12:00 → "06h00-12h00". Tan ca lúc nửa đêm ghi là 24h00
export const shiftLabel = (a, b) => `${a.replace(':', 'h')}-${b === '00:00' ? '24h00' : b.replace(':', 'h')}`;

/** 1 ca với giờ chụp mặc định: 15 phút đầu ca, 15 phút từ giữa ca, 15 phút cuối ca */
function makeShift(no, start, end) {
  const long = (toMin(end) - toMin(start) + 1440) % 1440 || 1440;
  const from = (m) => [fromMin(m), fromMin(m + WINDOW_MIN)];
  return { no, start, end, dau: from(toMin(start)), giua: from(toMin(start) + Math.round(long / 2)), cuoi: from(toMin(end) - WINDOW_MIN) };
}

// Chi nhánh chưa chỉnh ca thì dùng 4 ca này
export const DEFAULT_SHIFTS = [
  makeShift(0, '00:00', '06:00'),
  makeShift(1, '06:00', '12:00'),
  makeShift(2, '12:00', '18:00'),
  makeShift(3, '18:00', '00:00'),
];

/** Ca làm của chi nhánh: [{ no, start, end, dau: [từ, đến], giua, cuoi }], dùng chung cho khung ảnh và chốt ca thu ngân */
export function branchShifts(branchId) {
  const json = q.get('SELECT shifts_json FROM branches WHERE id = ?', branchId)?.shifts_json;
  return json ? JSON.parse(json) : DEFAULT_SHIFTS;
}

/** Các khung của 1 nhóm: mỗi ca × mỗi mốc đã chọn (đầu / giữa / cuối ca). Ca qua đêm: khung cuối ca nằm ở sáng cùng ngày lịch */
export function groupSlotDefs(name, moments = ['dau', 'cuoi'], shifts = DEFAULT_SHIFTS) {
  const picked = MOMENTS.filter((m) => moments.includes(m));
  const out = [];
  for (const s of shifts) {
    for (const moment of picked) {
      const [from, to] = s[moment];
      out.push({
        name: `${name} ${MOMENT_VI[moment]} ${shiftLabel(s.start, s.end)}`,
        start_time: from,
        deadline_min: (toMin(to) - toMin(from) + 1440) % 1440,
        late_min: 0,
        moment,
        shift: s.no,
      });
    }
  }
  return out;
}

/** Kiểm tra thông tin nhóm khung; trả về chuỗi lỗi hoặc null */
export function groupError(branchId, v, exceptKey = null) {
  if (!v.name) return 'Nhập tên khung (vd Pha chế)';
  if (!['barista', 'server', 'cashier'].includes(v.role)) return 'Chọn nhân viên phụ trách';
  if (!v.moments?.length) return 'Chọn ít nhất 1 thời điểm: đầu ca, giữa ca hoặc cuối ca';
  const dup = q.get(
    'SELECT 1 FROM slots WHERE branch_id = ? AND active = 1 AND group_name = ? AND item_group IS NOT ? LIMIT 1',
    branchId, v.name, exceptKey,
  );
  return dup ? `Đã có khung "${v.name}"` : null;
}

function insertSlot(branchId, key, v, d, createdBy) {
  const r = q.run(
    `INSERT INTO slots (branch_id, name, role, start_time, deadline_min, late_min, weekdays, item_group, group_name, moment, shift_no, created_by)
     VALUES (?, ?, ?, ?, ?, ?, '0123456', ?, ?, ?, ?, ?)`,
    branchId, d.name, v.role, d.start_time, d.deadline_min, d.late_min, key, v.name, d.moment, d.shift, createdBy,
  );
  return Number(r.lastInsertRowid);
}

/** Tạo nhóm khung dùng chung hạng mục + ảnh mẫu. items: tên hạng mục ban đầu (tùy chọn). Trả về mã nhóm. */
export function createSlotGroup(branchId, v, createdBy, items = []) {
  const key = 'g' + crypto.randomBytes(5).toString('hex');
  for (const d of groupSlotDefs(v.name, v.moments, branchShifts(branchId))) {
    const id = insertSlot(branchId, key, v, d, createdBy);
    items.forEach((title, i) => q.run('INSERT INTO slot_items (slot_id, position, title) VALUES (?, ?, ?)', id, i + 1, title));
  }
  return key;
}

/** Sửa nhóm: đổi tên / vai trò / thời điểm. Thêm mốc mới thì chép hạng mục + ảnh mẫu; bỏ mốc thì tắt khung đó. */
export function updateSlotGroup(key, v, userId) {
  const slots = q.all('SELECT * FROM slots WHERE item_group = ? AND active = 1 ORDER BY id', key);
  if (!slots.length) return [];
  const template = q.all('SELECT * FROM slot_items WHERE slot_id = ? ORDER BY position, id', slots[0].id);
  const found = new Set();
  for (const d of groupSlotDefs(v.name, v.moments, branchShifts(slots[0].branch_id))) {
    const s = slots.find((x) => x.moment === d.moment && x.shift_no === d.shift);
    if (s) {
      found.add(s.id);
      q.run('UPDATE slots SET name = ?, group_name = ?, role = ?, start_time = ?, deadline_min = ?, late_min = ? WHERE id = ?',
        d.name, v.name, v.role, d.start_time, d.deadline_min, d.late_min, s.id);
    } else {
      const id = insertSlot(slots[0].branch_id, key, v, d, userId);
      found.add(id);
      for (const it of template) {
        q.run('INSERT INTO slot_items (slot_id, position, title, criteria, sample_path, sample_owner_id) VALUES (?, ?, ?, ?, ?, ?)',
          id, it.position, it.title, it.criteria, it.sample_path, it.sample_owner_id);
      }
    }
  }
  for (const s of slots) if (!found.has(s.id)) q.run('UPDATE slots SET active = 0 WHERE id = ?', s.id);
  return q.all('SELECT * FROM slots WHERE item_group = ? ORDER BY id', key);
}

/** Chuyển khung nhóm cũ (tạo trước khi có mốc đầu/giữa/cuối ca) sang giờ mới. Chạy nhiều lần không sao. */
export function migrateGroupSlots() {
  const changed = [];
  for (const s of q.all('SELECT * FROM slots WHERE item_group IS NOT NULL AND moment IS NULL')) {
    const m = /\s(đầu|giữa|cuối) ca\s+(\d\d)h00-(\d\d)h00$/i.exec(s.name);
    if (!m) continue;
    const moment = { 'đầu': 'dau', 'giữa': 'giua', 'cuối': 'cuoi' }[m[1].toLowerCase()];
    const shift = DEFAULT_SHIFTS.findIndex((s) => s.start.startsWith(m[2]));
    if (shift < 0) continue;
    q.run(
      `UPDATE slots SET moment = ?, shift_no = ?, start_time = ?, deadline_min = ?, late_min = 0, weekdays = '0123456', cash_close = 0 WHERE id = ?`,
      moment, shift, DEFAULT_SHIFTS[shift][moment][0], WINDOW_MIN, s.id,
    );
    changed.push(s.id);
  }
  return changed;
}

/** Mật khẩu mặc định = 4 số cuối số điện thoại */
export const defaultPin = (phone) => String(phone).replace(/\D/g, '').slice(-4);
