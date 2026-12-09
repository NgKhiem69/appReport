// Dữ liệu mẫu dùng chung cho "npm run seed" và cho test
import bcrypt from 'bcryptjs';
import { q, tx } from './db.js';
import { vnDateStr } from './time.js';
import { ensureSessionsForDate } from '../modules/reports/sessions.js';
import { createShiftSlots, defaultPin } from '../modules/manage/shifts.js';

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
    // Pha chế + phục vụ: đầu/cuối ca của 4 ca (00-06, 06-12, 12-18, 18-24), gửi ảnh trước 15 phút
    createShiftSlots(branchId, 'barista', managerId);
    createShiftSlots(branchId, 'server', managerId);
    // Thu ngân: 8 khung giống trên, cuối ca kèm chốt ca thu ngân (tiền + sổ đồ khô)
    createShiftSlots(branchId, 'cashier', managerId);
  });
  ensureSessionsForDate(vnDateStr());
}
