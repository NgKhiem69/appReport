// Tạo dữ liệu mẫu để chạy thử local.  npm run seed  |  npm run seed:reset (xóa sạch rồi tạo lại)
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, UPLOAD_DIR } from './core/config.js';

if (process.argv.includes('--reset')) {
  for (const f of ['app.db', 'app.db-wal', 'app.db-shm']) fs.rmSync(path.join(DATA_DIR, f), { force: true });
  fs.rmSync(UPLOAD_DIR, { recursive: true, force: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const { q } = await import('./core/db.js');
const { seedDemo, ACCOUNTS } = await import('./core/demo-data.js');

if (q.get('SELECT 1 FROM users LIMIT 1')) {
  console.log('Đã có dữ liệu, bỏ qua. Dùng "npm run seed:reset" để tạo lại từ đầu.');
  process.exit(0);
}
seedDemo();

console.log('Đã tạo dữ liệu mẫu. Tài khoản (mật khẩu = 4 số cuối SĐT):');
for (const a of ACCOUNTS) console.log(`  ${a.phone}  ${a.name}  [${a.roles}]`);
