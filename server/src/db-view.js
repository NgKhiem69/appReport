// Xem nhanh dữ liệu SQLite (CHỈ ĐỌC – không sửa gì). Không cần cài thêm phần mềm.
//   npm run db                         danh sách bảng + số dòng
//   npm run db -- users                20 dòng mới nhất của bảng users
//   npm run db -- users 50             50 dòng mới nhất
//   npm run db -- "SELECT ..."         chạy câu SELECT tùy ý
// Cột bí mật (mã PIN đã mã hóa, mã liên kết Zalo) luôn được che.
import path from 'node:path';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { DATA_DIR } from './core/config.js';

const FILE = path.join(DATA_DIR, 'app.db');
if (!fs.existsSync(FILE)) {
  console.error('Chưa có file dữ liệu: ' + FILE + '\nChạy "npm run seed" để tạo dữ liệu mẫu.');
  process.exit(1);
}
const db = new DatabaseSync(FILE, { readOnly: true });
const HIDDEN = new Set(['pin_hash', 'zalo_link_code']);
const hide = (rows) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, HIDDEN.has(k) && v ? '***' : short(v)])));
const short = (v) => (typeof v === 'string' && v.length > 60 ? v.slice(0, 57) + '…' : v);

const [arg, limitArg] = process.argv.slice(2);
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((t) => t.name);

if (!arg) {
  console.log(`File: ${FILE}  (${(fs.statSync(FILE).size / 1024).toFixed(0)} KB)\n`);
  console.table(tables.map((name) => ({ bảng: name, 'số dòng': db.prepare(`SELECT COUNT(*) AS n FROM "${name}"`).get().n })));
  console.log('Xem 1 bảng: npm run db -- <tên bảng>   ·   Câu lệnh: npm run db -- "SELECT ..."');
} else if (/^\s*(select|with|pragma)\b/i.test(arg)) {
  console.table(hide(db.prepare(arg).all()));
} else if (tables.includes(arg)) {
  const limit = Math.min(Number(limitArg) || 20, 500);
  const cols = db.prepare(`PRAGMA table_info("${arg}")`).all();
  const order = cols.some((c) => c.name === 'id') ? 'ORDER BY id DESC' : '';
  const total = db.prepare(`SELECT COUNT(*) AS n FROM "${arg}"`).get().n;
  console.log(`Bảng ${arg}: ${total} dòng · cột: ${cols.map((c) => c.name).join(', ')}\n`);
  console.table(hide(db.prepare(`SELECT * FROM "${arg}" ${order} LIMIT ${limit}`).all()));
} else {
  console.error(`Không có bảng "${arg}". Các bảng: ${tables.join(', ')}`);
  process.exit(1);
}
