// Thêm sẵn 12 loại bánh (tên, giá, ảnh) vào Sổ bánh. Chạy trong thư mục server:
//   npm run menu-banh                             cho chi nhánh duy nhất
//   npm run menu-banh -- --chi-nhanh "Tên"        cho 1 chi nhánh
import { q } from './core/db.js';
import { addMenuCakes } from './modules/daily/menu.js';

const at = process.argv.indexOf('--chi-nhanh');
const name = at >= 0 ? process.argv[at + 1] : null;
const all = q.all('SELECT id, name FROM branches ORDER BY id');
const branch = name ? all.find((b) => b.name.toLowerCase() === name.toLowerCase()) : all.length === 1 ? all[0] : null;

if (!branch) {
  console.error(`Chọn chi nhánh bằng --chi-nhanh "Tên". Đang có: ${all.map((b) => b.name).join(', ') || 'chưa có chi nhánh nào'}`);
  process.exitCode = 1;
} else {
  const { added, photos, noPhoto } = await addMenuCakes(branch.id);
  console.log(`Chi nhánh ${branch.name}: thêm ${added.length} loại bánh, tải ${photos} ảnh.${added.length || photos || noPhoto.length ? '' : ' Đã có đủ từ trước.'}`);
  if (noPhoto.length) console.log(`Chưa tải được ảnh: ${noPhoto.join(', ')}. Chạy lại lệnh này, hoặc thêm ảnh ở trang Bánh và tủ lạnh.`);
}
