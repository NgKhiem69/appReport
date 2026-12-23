// Tạo hoặc xóa dữ liệu ảo của Sổ tồn kho. Chạy trong thư mục server:
//   npm run demo-kho                              tạo cho chi nhánh duy nhất
//   npm run demo-kho -- --chi-nhanh "Tên"         tạo cho 1 chi nhánh
//   npm run demo-kho -- --xoa                     xóa đúng dữ liệu ảo đã tạo (thêm --chi-nhanh nếu có nhiều chi nhánh)
import { q } from './core/db.js';
import { addDemoStock, removeDemoStock } from './modules/stock/demo.js';

const args = process.argv.slice(2);
const at = args.indexOf('--chi-nhanh');
const name = at >= 0 ? args[at + 1] : null;
const all = q.all('SELECT id, name FROM branches ORDER BY id');
const branch = name ? all.find((b) => b.name.toLowerCase() === name.toLowerCase()) : all.length === 1 ? all[0] : null;
const admin = q.all('SELECT id, name, roles FROM users WHERE active = 1').find((u) => u.roles.split(',').includes('admin'));

try {
  if (!branch) throw new Error(`Chọn chi nhánh bằng --chi-nhanh "Tên". Đang có: ${all.map((b) => b.name).join(', ') || 'chưa có chi nhánh nào'}`);
  if (args.includes('--xoa')) {
    removeDemoStock(branch.id);
    console.log(`Đã xóa dữ liệu ảo của Sổ tồn kho, chi nhánh ${branch.name}.`);
  } else {
    if (!admin) throw new Error('Chưa có tài khoản quản trị');
    const n = addDemoStock(branch.id, admin);
    console.log(`Đã tạo cho chi nhánh ${branch.name}: ${n.ingredients} nguyên liệu, ${n.dishes} món, ${n.purchases} lần nhập hàng, kèm hủy hàng và kiểm kê.`);
    console.log('Xóa lại: npm run demo-kho -- --xoa');
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
