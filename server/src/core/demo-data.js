// Dữ liệu mẫu dùng chung cho "npm run seed" và cho test
import bcrypt from 'bcryptjs';
import { q, tx } from './db.js';
import { vnDateStr } from './time.js';
import { ensureSessionsForDate } from '../modules/reports/sessions.js';
import { createSlotGroup, defaultPin, DEFAULT_ITEMS, ensureDryItems } from '../modules/manage/shifts.js';

// Tài khoản thử. Mật khẩu = 4 số cuối số điện thoại.
export const ACCOUNTS = [
  { name: 'Quản trị hệ thống', phone: '0900000000', roles: 'admin', branch: false },
  { name: 'Quản lý Moonlight', phone: '0900000001', roles: 'manager' },
  { name: 'Trần Thanh Tân', phone: '0900000002', roles: 'barista' },
  { name: 'Lê Minh Phục', phone: '0900000003', roles: 'server' },
  { name: 'Nguyễn Gia Khiêm', phone: '0900000004', roles: 'cashier,server' },
];

/** Tạo chi nhánh, tài khoản, khung ca mẫu. Gọi khi CSDL còn trống. */
export function seedDemo() {
  tx(() => {
    const b = q.run('INSERT INTO branches (name, address) VALUES (?, ?)', 'Moonlight', 'Nha Trang, Khánh Hòa');
    const branchId = Number(b.lastInsertRowid);
    let managerId = null;
    for (const a of ACCOUNTS) {
      const r = q.run(
        'INSERT INTO users (name, phone, pin_hash, roles, branch_id) VALUES (?, ?, ?, ?, ?)',
        a.name, a.phone, bcrypt.hashSync(defaultPin(a.phone), 10), a.roles, a.branch === false ? null : branchId,
      );
      if (a.roles === 'manager') managerId = Number(r.lastInsertRowid);
    }
    // Khung ảnh vệ sinh: mỗi nhóm = đầu ca + cuối ca của 4 ca, dùng chung hạng mục + ảnh mẫu
    const moments = ['dau', 'cuoi'];
    createSlotGroup(branchId, { name: 'Pha chế', role: 'barista', moments }, managerId, DEFAULT_ITEMS.barista);
    createSlotGroup(branchId, { name: 'Phục vụ', role: 'server', moments }, managerId, DEFAULT_ITEMS.server);
    createSlotGroup(branchId, { name: 'Thu ngân', role: 'cashier', moments }, managerId, DEFAULT_ITEMS.cashier);
    // Sổ đồ khô cho mục Thu ngân (chốt ca riêng, không gắn với khung ảnh)
    ensureDryItems(branchId);
  });
  ensureSessionsForDate(vnDateStr());
}
