// Tạo chi nhánh demo + tài khoản cho Ban Giám khảo dùng thử, tách riêng khỏi chi nhánh thật
// (giám khảo không thấy nhân viên, số liệu của quán thật).
//   npm run seed:judges                 tạo (chạy lại không tạo trùng; tài khoản đã có giữ nguyên mật khẩu)
//   npm run seed:judges -- --reset-pin  cấp mật khẩu mới cho các tài khoản giám khảo
// Mật khẩu 6 số được sinh ngẫu nhiên lúc chạy và chỉ in ra màn hình 1 lần – không lưu trong code.
// Chi nhánh demo không gắn nhóm Zalo nên không gửi tin Zalo nào.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { q, tx } from './core/db.js';
import { vnDateStr } from './core/time.js';
import { createSlotGroup, DEFAULT_ITEMS, ensureDryItems } from './modules/manage/shifts.js';
import { CHECKLIST_TEMPLATES, setChecklist } from './modules/manage/checklists.js';
import { ensureSessionsForDate } from './modules/reports/sessions.js';

const BRANCH = 'Chi nhánh Demo (Giám khảo)';
const RESET = process.argv.includes('--reset-pin');
const ACCOUNTS = [
  { name: 'Giám khảo – Quản lý', phone: '0990000101', roles: 'manager' },
  { name: 'Giám khảo – Pha chế', phone: '0990000102', roles: 'barista' },
  { name: 'Giám khảo – Phục vụ', phone: '0990000103', roles: 'server' },
  { name: 'Giám khảo – Thu ngân', phone: '0990000104', roles: 'cashier,server' },
];
const ROLE_VI = { manager: 'Quản lý chi nhánh', barista: 'Pha chế', server: 'Phục vụ', 'cashier,server': 'Thu ngân + Phục vụ' };
const newPin = () => String(crypto.randomInt(100000, 1000000));

let branch = q.get('SELECT * FROM branches WHERE name = ?', BRANCH);
const out = [];
const lists = [];
tx(() => {
  if (!branch) {
    const id = Number(q.run('INSERT INTO branches (name, address) VALUES (?, ?)', BRANCH, 'Dữ liệu thử nghiệm cho Ban Giám khảo').lastInsertRowid);
    branch = q.get('SELECT * FROM branches WHERE id = ?', id);
    console.log('+ Tạo chi nhánh:', BRANCH);
  }
  for (const a of ACCOUNTS) {
    const u = q.get('SELECT id, branch_id FROM users WHERE phone = ?', a.phone);
    if (u && u.branch_id !== branch.id) throw new Error(`Số ${a.phone} đã là tài khoản của chi nhánh khác – không đụng tới`);
    if (u && !RESET) {
      out.push({ ...a, pin: '(giữ mật khẩu cũ – thêm --reset-pin để cấp mới)' });
      continue;
    }
    const pin = newPin();
    if (u) q.run('UPDATE users SET pin_hash = ?, active = 1 WHERE id = ?', bcrypt.hashSync(pin, 10), u.id);
    else q.run('INSERT INTO users (name, phone, pin_hash, roles, branch_id) VALUES (?, ?, ?, ?, ?)', a.name, a.phone, bcrypt.hashSync(pin, 10), a.roles, branch.id);
    out.push({ ...a, pin });
  }
});
// Khung báo cáo ảnh + checklist giống quán thật (chỉ tạo lần đầu)
if (!q.get('SELECT 1 FROM slots WHERE branch_id = ?', branch.id)) {
  tx(() => {
    const manager = q.get("SELECT id FROM users WHERE phone = '0990000101'").id;
    const moments = ['dau', 'cuoi'];
    const groups = [
      ['Pha chế', 'barista', DEFAULT_ITEMS.barista, 'pha_che'],
      ['Phục vụ', 'server', DEFAULT_ITEMS.server, 've_sinh'],
      ['Thu ngân', 'cashier', DEFAULT_ITEMS.cashier, null],
    ];
    for (const [name, role, items, tpl] of groups) {
      const key = createSlotGroup(branch.id, { name, role, moments }, manager, items);
      if (tpl) lists.push([key, tpl]);
    }
  });
  // setChecklist tự mở transaction riêng nên chạy sau
  for (const [key, tpl] of lists) setChecklist({ item_group: key }, CHECKLIST_TEMPLATES[tpl].items);
  console.log('+ Tạo khung báo cáo Pha chế, Phục vụ (checklist nhà vệ sinh), Thu ngân');
}
ensureDryItems(branch.id);
ensureSessionsForDate(vnDateStr());

console.log(`\nTài khoản Ban Giám khảo – ${BRANCH}`);
console.log('Đăng nhập: số điện thoại + mật khẩu bên dưới\n');
for (const a of out) console.log(`  ${ROLE_VI[a.roles].padEnd(20)} ${a.phone}   mật khẩu: ${a.pin}`);
console.log('\nThêm dữ liệu lịch sử cho chi nhánh demo (để có sổ tồn, chốt ca, Excel):');
console.log(`  npm run seed:history -- --branch "${BRANCH}" --from 2026-11-01 --to ${vnDateStr()}`);
