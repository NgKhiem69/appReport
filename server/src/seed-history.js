// Tạo dữ liệu lịch sử (sổ tồn bar, sổ tồn quầy, chốt ca thu ngân + sổ đồ khô) cho một chi nhánh, để demo / thử báo cáo.
//   npm run seed:history -- --branch Moonlight --from 2026-12-01 --to 2026-12-17
// An toàn khi chạy trên dữ liệu thật:
//   - Phiếu / ca đã gửi hoặc đã xác nhận: giữ nguyên, không ghi đè (số tồn của nó dùng làm đầu ngày sau).
//   - Chỉ tạo phiếu / ca đã qua hạn gửi (không tạo dữ liệu cho tương lai).
//   - Không gửi thông báo chuông, không nhắn Zalo, không gọi AI.
import crypto from 'node:crypto';
import { q } from './core/db.js';
import { vnAt, addMinutes } from './core/time.js';
import { DEFAULT_SHIFTS, ensureDryItems } from './modules/manage/shifts.js';
import { cashShiftName, cashShiftTimes } from './modules/cash/shifts.js';
import { saveClosing, closingDto } from './modules/cash/service.js';
import { ensureSheet, saveSheet, sheetDto } from './modules/stock/service.js';
import { activeItems } from './modules/stock/items.js';

const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : def;
};
const branchName = arg('branch', 'Moonlight');
const from = arg('from');
const to = arg('to');
if (!/^\d{4}-\d{2}-\d{2}$/.test(from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(to || '') || from > to) {
  console.error('Cách dùng: npm run seed:history -- --branch Moonlight --from 2026-12-01 --to 2026-12-17');
  process.exit(1);
}

const branch = q.get('SELECT * FROM branches WHERE name = ?', branchName);
if (!branch) {
  console.error(`Không có chi nhánh "${branchName}". Có: ${q.all('SELECT name FROM branches').map((b) => b.name).join(', ')}`);
  process.exit(1);
}
const staff = (role) =>
  q.all(`SELECT id, name FROM users WHERE branch_id = ? AND active = 1 AND (',' || roles || ',') LIKE ?`, branch.id, `%,${role},%`);
const manager = staff('manager')[0] || q.get("SELECT id, name FROM users WHERE (',' || roles || ',') LIKE '%,admin,%' LIMIT 1");
const cashiers = staff('cashier');
const baristas = staff('barista');
const quayStaff = [...baristas, ...staff('server'), ...cashiers];
if (!manager || !cashiers.length || !baristas.length) {
  console.error('Chi nhánh cần có ít nhất 1 quản lý, 1 thu ngân, 1 pha chế.');
  process.exit(1);
}

// Số ngẫu nhiên có hạt giống (chạy lại cho cùng kết quả)
let seed = [...branchName + from].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const k1000 = (a, b) => int(a / 1000, b / 1000) * 1000;

const days = [];
for (let d = new Date(from + 'T12:00:00+07:00'); d <= new Date(to + 'T12:00:00+07:00'); d.setDate(d.getDate() + 1)) {
  days.push(d.toISOString().slice(0, 10));
}
const now = new Date();
const iso = (d) => d.toISOString();
const stat = { stock: 0, stockKept: 0, cash: 0, cashKept: 0, future: 0 };

// ---------- Sổ tồn bar / quầy ----------
// Mỗi món có mức dùng mỗi ngày; xuống dưới ngưỡng thì nhập thêm
const profile = {};
function itemProfile(book, it) {
  const key = book + it.id;
  if (!profile[key]) {
    const big = /ly|nắp|ống hút|thìa|túi|bao tay|giấy/i.test(it.name);
    profile[key] = big
      ? { start: int(150, 400), use: [30, 60], low: 80, buy: [200, 400] }
      : { start: int(4, 15), use: [0, 2], low: 3, buy: [6, 12] };
  }
  return profile[key];
}

function seedStock(book, date, oddDays) {
  const sheet = ensureSheet(branch.id, book, date);
  if (sheet.status !== 'draft') return void stat.stockKept++;
  if (new Date(sheet.deadline_at) > now) return void stat.future++;
  const dto = sheetDto(sheet);
  const odd = oddDays.has(date);
  let oddDone = false;
  const lines = dto.lines.map((l) => {
    const p = itemProfile(book, { id: l.item_id, name: l.name });
    const opening = l.prev_closing ?? l.opening ?? p.start;
    const imported = opening <= p.low ? int(...p.buy) : null;
    let closing = Math.max(0, opening + (imported || 0) - int(...p.use));
    // Một vài ngày cố ý có sai sót (đếm thừa) để thấy luồng quản lý kiểm tra
    if (odd && !oddDone && !imported && opening > 2) {
      closing = opening + 2;
      oddDone = true;
    }
    return { item_id: l.item_id, opening, imported, closing };
  });
  const user = book === 'bar' ? pick(baristas) : pick(quayStaff);
  {
    saveSheet(sheet, user, { lines, note: oddDone ? 'Đếm lại cuối ca' : '' }, { editOpening: true });
    const issues = sheetDto(sheet).issues;
    const submitted = addMinutes(new Date(sheet.opens_at), int(10, 80));
    const confirmed = addMinutes(new Date(sheet.deadline_at), int(420, 600)); // sáng hôm sau
    q.run(
      `UPDATE stock_sheets SET status = 'confirmed', submitted_at = ?, issues_json = ?, user_id = ?,
         confirmed_by = ?, confirmed_at = ?, confirm_note = ?, ai_status = 'skipped' WHERE id = ?`,
      iso(submitted), JSON.stringify(issues), user.id, manager.id, iso(confirmed),
      issues.length ? 'Đã kiểm tra lại với nhân viên – nhập hàng chưa ghi sổ, đã bổ sung' : null, sheet.id,
    );
  }
  stat.stock++;
}

// ---------- Chốt ca thu ngân + sổ đồ khô ----------
const FLOAT = 1000000; // tiền lẻ để lại két mỗi ca
const dryProfile = {};
function ensureCashShift(date, no) {
  const t = cashShiftTimes(date, DEFAULT_SHIFTS[no]);
  q.run(
    `INSERT OR IGNORE INTO cash_shifts (branch_id, date, shift_no, code, slot_name, opens_at, deadline_at, closes_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    branch.id, date, no, crypto.randomBytes(6).toString('base64url'), cashShiftName(DEFAULT_SHIFTS[no]), t.opens_at, t.deadline_at, t.closes_at,
  );
  return q.get(
    'SELECT ss.*, b.name AS branch_name FROM cash_shifts ss JOIN branches b ON b.id = ss.branch_id WHERE ss.branch_id = ? AND ss.date = ? AND ss.shift_no = ?',
    branch.id, date, no,
  );
}

const EXPENSES = ['Mua đá viên', 'Mua chanh, tắc', 'Tiền gửi xe nhập hàng', 'Mua sữa tươi bổ sung', 'Mua bao rác'];
function seedCash(date, no, short, oddDry) {
  const s = ensureCashShift(date, no);
  const saved = q.get('SELECT status FROM cash_closings WHERE shift_id = ?', s.id);
  if (saved && saved.status !== 'draft') return void stat.cashKept++;
  if (new Date(s.deadline_at) > now) return void stat.future++;
  const cur = closingDto(s);
  const opening = cur.money.opening_cash ?? FLOAT;
  const open = no > 0; // 00h-06h quán đóng cửa
  const weekend = [0, 6].includes(new Date(date + 'T12:00:00+07:00').getDay());
  const boost = weekend ? 1.4 : 1;
  const m = { opening_cash: opening, cash_sales: 0, transfer: 0, delivery_app: 0, other_income: 0, expenses: 0, discount_bills: 0, discount_amount: 0, cash_moved: 0 };
  let note = no === 0 ? 'Quán đóng cửa, không phát sinh' : '';
  if (open) {
    const base = [0, [900000, 2200000], [1500000, 3200000], [2200000, 4500000]][no];
    m.cash_sales = Math.round(k1000(...base) * boost / 1000) * 1000;
    m.transfer = Math.round(k1000(base[0] * 1.2, base[1] * 1.5) * boost / 1000) * 1000;
    m.delivery_app = rnd() < 0.7 ? k1000(150000, 900000) : 0;
    if (rnd() < 0.35) {
      m.expenses = k1000(40000, 250000);
      note = pick(EXPENSES);
    }
    if (rnd() < 0.4) {
      m.discount_bills = int(1, 4);
      m.discount_amount = m.discount_bills * pick([10000, 15000, 20000]);
    }
  }
  const expected = m.opening_cash + m.cash_sales - m.expenses;
  m.cash_moved = Math.max(0, expected - FLOAT); // nộp phần dư cho quản lý, để lại tiền lẻ
  const diff = short ? -pick([20000, 50000]) : 0; // vài ca cố ý thiếu két
  m.closing_cash = expected - m.cash_moved + diff;
  if (short) note = (note ? note + '. ' : '') + 'Thối nhầm tiền cho khách';

  // Đồ khô: bán theo ca, ca sáng đầu ngày nhập thêm món sắp hết
  const items = cur.items.map((it) => {
    const p = (dryProfile[it.id] ||= { start: int(15, 40), sell: /bia|coca|sting|bò húc|tiger|heineken|corona/i.test(it.name) ? [2, 4] : [1, 2] });
    const op = it.prev_actual ?? it.opening ?? p.start;
    const imported = no === 1 && op < 10 ? int(20, 30) : null;
    const sold = open ? Math.min(op + (imported || 0), int(...p.sell)) : 0;
    return { id: it.id, opening: op, imported, actual: op + (imported || 0) - sold };
  });
  // Ca cố ý đếm thừa 1 món đồ khô (quên ghi nhập) để thấy cảnh báo
  if (oddDry && items[2]) items[2].actual = items[2].opening + (items[2].imported || 0) + 1;
  const user = pick(cashiers);
  {
    saveClosing(s, user, { money: m, items, note }, { lockOpening: false });
    const after = closingDto(s);
    const submitted = addMinutes(new Date(s.opens_at), int(15, 50));
    const confirmed = addMinutes(new Date(s.deadline_at), int(60, 240));
    q.run(
      `UPDATE cash_closings SET status = 'confirmed', submitted_at = ?, issues_json = ?, user_id = ?, stock_match = 1,
         confirmed_by = ?, confirmed_at = ?, confirm_note = ?, ai_status = 'skipped' WHERE shift_id = ?`,
      iso(submitted), JSON.stringify(after.issues), user.id, manager.id, iso(confirmed),
      short ? 'Đã trừ lương thu ngân phần thiếu két' : oddDry ? 'Nhập thêm hàng chưa ghi sổ – đã kiểm tra' : null, s.id,
    );
  }
  stat.cash++;
}

// Vài ngày có sai sót cố ý (để có dữ liệu cho phần cảnh báo)
const oddStock = new Set(days.filter((_, i) => i % 6 === 4));
const shortShifts = new Set(days.filter((_, i) => i % 5 === 2).map((d) => d + ':' + int(1, 3)));

ensureDryItems(branch.id);
console.log(`Chi nhánh ${branch.name}: ${from} → ${to} (${days.length} ngày)`);
for (const date of days) {
  for (let no = 0; no < DEFAULT_SHIFTS.length; no++) seedCash(date, no, shortShifts.has(date + ':' + no), oddStock.has(date) && no === 2);
  seedStock('bar', date, oddStock);
  seedStock('quay', date, oddStock);
}
console.log(`  Sổ bar ${activeItems(branch.id, 'bar').length} món, sổ quầy ${activeItems(branch.id, 'quay').length} món, đồ khô ${q.get('SELECT COUNT(*) n FROM dry_items WHERE branch_id = ? AND active = 1', branch.id).n} món`);
console.log(`  Sổ tồn: tạo ${stat.stock} phiếu, giữ nguyên ${stat.stockKept} phiếu đã có`);
console.log(`  Chốt ca: tạo ${stat.cash} ca, giữ nguyên ${stat.cashKept} ca đã có`);
if (stat.future) console.log(`  Bỏ qua ${stat.future} phiếu / ca chưa tới hạn gửi`);
