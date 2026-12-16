// Thêm nhân viên bằng code (không cần vào giao diện web).
// Cách dùng: sửa danh sách NHAN_VIEN bên dưới rồi chạy trong thư mục server:
//   npm.cmd run add-users
// Chạy lại nhiều lần không sao: số điện thoại đã có sẽ được bỏ qua.
// Hoặc để danh sách trong file data/nhan-vien.json (không đưa lên git) – cùng dạng như NHAN_VIEN bên dưới.
// Trên máy chủ: chép file lên /opt/shiftreport/server/data/ rồi chạy: sudo -u shiftreport npm run add-users
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { DATA_DIR } from './core/config.js';
import { q } from './core/db.js';
import { ROLES } from './core/auth.js';
import { defaultPin } from './modules/manage/shifts.js';

// Vai trò: 'barista' = Pha chế, 'server' = Phục vụ, 'cashier' = Thu ngân, 'manager' = Quản lý, 'admin' = Quản trị
// Một người có thể có nhiều vai trò, vd ['barista', 'cashier'].
// chi_nhanh: tên chi nhánh đúng như trên web (bỏ trống với admin).
// mat_khau: bỏ trống thì mặc định là 4 số cuối số điện thoại.
const NHAN_VIEN = [
  // { ten: 'Nguyễn Văn A', sdt: '0912345678', vai_tro: ['barista'], chi_nhanh: 'Moonlight' },
  // { ten: 'Trần Thị B', sdt: '0987654321', vai_tro: ['server', 'cashier'], chi_nhanh: 'Moonlight', mat_khau: '1234' },
];

const FILE = path.join(DATA_DIR, 'nhan-vien.json');
if (fs.existsSync(FILE)) {
  NHAN_VIEN.push(...JSON.parse(fs.readFileSync(FILE, 'utf8').replace(/^\uFEFF/, '')));
  console.log('Đọc danh sách từ', FILE);
}

/** Tìm chi nhánh theo tên. Chưa có chi nhánh nào thì tạo; chỉ có đúng 1 chi nhánh thì dùng luôn chi nhánh đó. */
function findBranch(name) {
  const hit = q.get('SELECT id FROM branches WHERE name = ?', name);
  if (hit) return hit.id;
  const all = q.all('SELECT id, name FROM branches');
  if (all.length === 1) {
    console.log(`• Không có chi nhánh "${name}" – dùng chi nhánh duy nhất hiện có: ${all[0].name}`);
    return all[0].id;
  }
  if (!all.length && name) {
    console.log('+ Tạo chi nhánh:', name);
    return Number(q.run('INSERT INTO branches (name) VALUES (?)', name).lastInsertRowid);
  }
  return null;
}

let added = 0;
for (const nv of NHAN_VIEN) {
  const phone = String(nv.sdt || '').replace(/\D/g, '');
  const roles = [...new Set(nv.vai_tro || [])];
  const label = `${nv.ten} (${phone})`;
  if (!nv.ten || phone.length < 9) {
    console.log('✖ Bỏ qua – thiếu tên hoặc số điện thoại sai:', label);
    continue;
  }
  const badRole = roles.find((r) => !ROLES.includes(r));
  if (!roles.length || badRole) {
    console.log(`✖ Bỏ qua ${label} – vai trò không hợp lệ: ${badRole || '(trống)'}`);
    continue;
  }
  let branchId = null;
  if (!roles.includes('admin')) {
    branchId = findBranch(nv.chi_nhanh);
    if (!branchId) {
      const names = q.all('SELECT name FROM branches').map((b) => b.name).join(', ');
      console.log(`✖ Bỏ qua ${label} – không có chi nhánh "${nv.chi_nhanh}". Chi nhánh hiện có: ${names}`);
      continue;
    }
  }
  if (q.get('SELECT 1 FROM users WHERE phone = ?', phone)) {
    console.log('• Đã có, bỏ qua:', label);
    continue;
  }
  const pin = String(nv.mat_khau || defaultPin(phone));
  q.run(
    'INSERT INTO users (name, phone, pin_hash, roles, branch_id) VALUES (?, ?, ?, ?, ?)',
    nv.ten.trim(), phone, bcrypt.hashSync(pin, 10), roles.join(','), branchId,
  );
  added++;
  console.log(`✔ Đã thêm ${label} – ${roles.join(', ')}`);
}
console.log(`Xong: thêm ${added}/${NHAN_VIEN.length} nhân viên.`);
