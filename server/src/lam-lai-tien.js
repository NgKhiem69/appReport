// Xóa số tiền thử để bắt đầu ghi số thật. Giữ nguyên bánh, ảnh, món, nguyên liệu, số tồn. Chạy trong thư mục server:
//   npm run lam-lai-tien -- --chi-nhanh "Tên"                          chỉ xem trước, không xóa gì
//   npm run lam-lai-tien -- --chi-nhanh "Tên" --dong-y                 xóa thật (tự sao lưu trước)
//   npm run lam-lai-tien -- --chi-nhanh "Tên" --dong-y --ca-gio-cong   xóa cả giờ công đã chấm
import path from 'node:path';
import { DATA_DIR } from './core/config.js';
import { q } from './core/db.js';
import { vnd } from './core/book.js';
import { moneyToClear, restartMoney } from './modules/money/restart.js';

const KIND = { sale: 'Bán hàng', income: 'Thu khác', expense: 'Chi phí', purchase: 'Nhập hàng', payroll: 'Trả lương', debt_in: 'Thu nợ', debt_out: 'Trả nợ', transfer: 'Chuyển quỹ' };
const args = process.argv.slice(2);
const at = args.indexOf('--chi-nhanh');
const name = at >= 0 ? args[at + 1] || '' : null;
const all = q.all('SELECT id, name FROM branches ORDER BY id');
const branch = name !== null ? all.find((b) => b.name.toLowerCase() === name.toLowerCase()) : all.length === 1 ? all[0] : null;
const admin = q.all('SELECT id, name, roles FROM users WHERE active = 1').find((u) => u.roles.split(',').includes('admin'));
const hours = args.includes('--ca-gio-cong');

try {
  if (!branch) throw new Error(`Chọn chi nhánh bằng --chi-nhanh "Tên". Đang có: ${all.map((b) => b.name).join(', ') || 'chưa có chi nhánh nào'}`);
  if (!admin) throw new Error('Chưa có tài khoản quản trị');
  const found = moneyToClear(branch.id);
  console.log(`Chi nhánh ${branch.name}, sẽ xóa:`);
  for (const e of found.entries) console.log(`  ${KIND[e.kind] || e.kind}: ${e.n} khoản, ${vnd(e.total)}, từ ${e.first} đến ${e.last}`);
  console.log(`  Công nợ: ${found.debts} khoản`);
  console.log(`  Lịch sử kho: ${found.moves} dòng (số đang tồn và giá vốn giữ nguyên)`);
  console.log(`  Giờ công: ${hours ? `${found.hours} dòng` : `giữ lại ${found.hours} dòng, vẫn trừ vào lãi (thêm --ca-gio-cong để xóa)`}`);
  console.log('  Số dư 4 quỹ: đưa về 0');
  console.log('Giữ nguyên: bánh, ảnh, món, công thức, nguyên liệu, nhân viên, mức lương.');
  if (!args.includes('--dong-y')) {
    console.log('\nMới xem trước, CHƯA xóa gì. Thêm --dong-y vào cuối lệnh để xóa thật.');
  } else {
    const file = path.join(DATA_DIR, `app.db.truoc-lam-lai-tien-${Date.now()}`);
    q.run('VACUUM INTO ?', file);
    restartMoney(branch.id, admin, { hours });
    console.log(`\nĐã xóa. Bản sao lưu trước khi xóa: ${file}`);
    console.log('Tiếp theo: vào Quỹ và công nợ, bấm từng quỹ, nhập tiền thật đang có.');
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
