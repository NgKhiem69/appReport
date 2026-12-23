// Dữ liệu ảo cho Sổ tồn kho, dựa theo danh sách mẫu của trang DOLE Coffee & Bakery.
// Mọi dòng tạo ra được ghi số thứ tự vào bảng meta để xóa đúng những dòng đó, không đụng số liệu thật
import { q, tx } from '../../core/db.js';
import { vnDateStr } from '../../core/time.js';
import { Refuse, log, nowIso, num, vnd } from '../../core/book.js';
import { fundsOf } from '../money/funds.js';
import { addEntry } from '../money/entries.js';
import { addMove, replay } from './ledger.js';

const TEA = 'Nhà cung cấp Cà phê & Trà';
const BAKE = 'Đại lý Bột - Bơ - Phô mai';
const PACK = 'Bao bì & Vật tư F&B';

// [tên, đơn vị đếm, đơn vị mua, 1 đơn vị mua bằng bao nhiêu, tồn đầu, giá vốn 1 đơn vị đếm, báo khi còn, nhà cung cấp, còn mấy ngày hết hạn]
const ITEMS = [
  ['Cà phê hạt rang', 'g', 'kg', 1000, 2000, 260, 500, TEA],
  ['Trà lá đen', 'g', 'gói 500g', 500, 1000, 180, 300, TEA],
  ['Sữa tươi thanh trùng', 'ml', 'hộp 1L', 1000, 6000, 35, 2000, BAKE, 4],
  ['Syrup hương', 'ml', 'chai 750ml', 750, 1500, 200, 300, TEA],
  ['Đường cát', 'g', 'kg', 1000, 3000, 24, 1000, BAKE],
  ['Bột mì đa dụng', 'g', 'kg', 1000, 10000, 28, 3000, BAKE],
  ['Bơ lạt', 'g', 'kg', 1000, 2000, 240, 500, BAKE, 30],
  ['Trứng gà', 'quả', 'vỉ 30', 30, 18, 3200, 20, BAKE, 10], // để thấy nhãn Sắp hết
  ['Phô mai Mozzarella', 'g', 'kg', 1000, 2000, 210, 600, BAKE, 45],
  ['Thịt nguội', 'g', 'kg', 1000, 1500, 230, 400, BAKE, 6],
  ['Rau củ & sốt cà chua', 'g', 'kg', 1000, 2000, 65, 500, BAKE, 3],
  ['Ly nhựa / giấy + nắp', 'cái', 'cây 50', 50, 200, 1500, 50, PACK],
  ['Hộp pizza / hộp bánh', 'cái', 'xấp 50', 50, 24, 3500, 25, PACK],
];
// [tên, nhóm, giá bán, chi phí thêm, công thức 1 phần]
const DISHES = [
  ['Cà phê Latte', 'Cà phê', 45000, 1500, { 'Cà phê hạt rang': 18, 'Sữa tươi thanh trùng': 180, 'Ly nhựa / giấy + nắp': 1 }],
  ['Americano Đá', 'Cà phê', 38000, 1500, { 'Cà phê hạt rang': 18, 'Ly nhựa / giấy + nắp': 1 }],
  ['Trà Đào Cam Sả', 'Trà', 42000, 1500, { 'Trà lá đen': 10, 'Syrup hương': 25, 'Đường cát': 15, 'Ly nhựa / giấy + nắp': 1 }],
  ['DOLE Cream Coffee', 'Món đặc trưng', 55000, 1800, { 'Cà phê hạt rang': 20, 'Sữa tươi thanh trùng': 120, 'Syrup hương': 20, 'Ly nhựa / giấy + nắp': 1 }],
  ['Croissant Bơ Pháp', 'Bánh Âu', 40000, 1500, { 'Bột mì đa dụng': 80, 'Bơ lạt': 35, 'Trứng gà': 0.5, 'Đường cát': 10 }],
  ['Pizza Thịt Nguội Phô Mai', 'Pizza', 145000, 3500, { 'Bột mì đa dụng': 200, 'Phô mai Mozzarella': 100, 'Thịt nguội': 60, 'Rau củ & sốt cà chua': 80, 'Hộp pizza / hộp bánh': 1 }],
];
// [mấy ngày trước, tên, số đơn vị mua, tổng tiền, quỹ trả hoặc 'debt' = ghi nợ]
const PURCHASES = [
  [5, 'Cà phê hạt rang', 3, 810000, 'bank'],
  [4, 'Sữa tươi thanh trùng', 6, 216000, 'cash'],
  [3, 'Bơ lạt', 2, 470000, 'debt'],
  [2, 'Ly nhựa / giấy + nắp', 4, 310000, 'bank'],
  [1, 'Rau củ & sốt cà chua', 2, 136000, 'cash'],
];
const WASTES = [
  [3, 'Sữa tươi thanh trùng', 500, 'làm đổ'],
  [1, 'Rau củ & sốt cà chua', 200, 'bị dập'],
];
// Số đếm cuối ngày, lệch nhẹ so với sổ như ngoài thực tế
const COUNTS = [
  [2, { 'Cà phê hạt rang': 4980, 'Bột mì đa dụng': 9950, 'Đường cát': 2990 }],
  [0, { 'Sữa tươi thanh trùng': 11450, 'Ly nhựa / giấy + nắp': 398, 'Trứng gà': 17 }],
];

const key = (branchId) => 'demo_kho_' + branchId;
const saved = (branchId) => JSON.parse(q.get('SELECT value FROM meta WHERE key = ?', key(branchId))?.value || 'null');
const day = (n) => vnDateStr(new Date(Date.now() + n * 86400000));
const maxId = (table) => q.get(`SELECT COALESCE(MAX(id), 0) AS n FROM ${table}`).n;

/** Tạo dữ liệu ảo cho 1 chi nhánh. Chỉ chạy khi kho đang trống */
export function addDemoStock(branchId, user) {
  if (q.get('SELECT 1 FROM ingredients WHERE branch_id = ? AND active = 1', branchId) || saved(branchId)) throw new Refuse('Sổ tồn kho của chi nhánh này đã có dữ liệu');
  return tx(() => {
    const fund = Object.fromEntries(fundsOf(branchId).map((f) => [f.kind, f.id]));
    const logFrom = maxId('book_log');
    const id = {};
    const by = { branch_id: branchId, created_by: user.id };
    for (const [name, unit, buyUnit, perBuy, qty, cost, min, supplier, days] of ITEMS) {
      const ins = q.run(
        'INSERT INTO ingredients (branch_id, name, unit, buy_unit, per_buy, min_qty, expiry, supplier) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        branchId, name, unit, buyUnit, perBuy, min, days ? day(days) : null, supplier,
      );
      id[name] = Number(ins.lastInsertRowid);
      addMove({ ...by, ingredient_id: id[name], date: day(-6), phase: 0, kind: 'open', counted: qty, qty, value: qty * cost });
    }
    const dishes = DISHES.map(([name, category, price, extra, recipe]) => {
      const dish = Number(q.run('INSERT INTO dishes (branch_id, name, category, price, extra_cost) VALUES (?, ?, ?, ?, ?)', branchId, name, category, price, extra).lastInsertRowid);
      for (const [ing, qty] of Object.entries(recipe)) q.run('INSERT INTO dish_ingredients (dish_id, ingredient_id, qty) VALUES (?, ?, ?)', dish, id[ing], qty);
      return dish;
    });
    const entries = [];
    for (const [ago, name, qty, total, pay] of PURCHASES) {
      const [, , buyUnit, perBuy, , , , supplier] = ITEMS.find((i) => i[0] === name);
      const what = `${name}, ${num(qty)} ${buyUnit}`;
      const link = {};
      if (pay === 'debt') {
        const ins = q.run(
          "INSERT INTO debts (branch_id, date, direction, partner, note, amount, due, from_purchase, created_at) VALUES (?, ?, 'payable', ?, ?, ?, ?, 1, ?)",
          branchId, day(-ago), supplier, what, total, day(7), nowIso(),
        );
        link.debt_id = Number(ins.lastInsertRowid);
      } else {
        entries.push((link.entry_id = addEntry({ ...by, date: day(-ago), kind: 'purchase', amount: total, fund_id: fund[pay], note: `${what}, ${supplier}` })));
      }
      addMove({ ...by, ingredient_id: id[name], date: day(-ago), kind: 'in', qty: qty * perBuy, value: total, note: supplier, ...link });
      log(user, branchId, 'Nhập hàng', `${what}, ${vnd(total)}`);
    }
    for (const [ago, name, qty, note] of WASTES) addMove({ ...by, ingredient_id: id[name], date: day(-ago), kind: 'waste', qty: -qty, note });
    for (const [ago, counts] of COUNTS) {
      for (const [name, counted] of Object.entries(counts)) addMove({ ...by, ingredient_id: id[name], date: day(-ago), phase: 2, kind: 'count', counted });
    }
    const ingredients = Object.values(id);
    ingredients.forEach(replay);
    const logs = q.all('SELECT id FROM book_log WHERE id > ?', logFrom).map((x) => x.id);
    q.run('INSERT INTO meta (key, value) VALUES (?, ?)', key(branchId), JSON.stringify({ ingredients, dishes, entries, logs }));
    return { ingredients: ingredients.length, dishes: dishes.length, purchases: PURCHASES.length };
  });
}

/** Xóa đúng dữ liệu ảo đã tạo, kể cả các lần nhập, bán, trả nợ thử trên đó. Số liệu khác giữ nguyên */
export function removeDemoStock(branchId) {
  const demo = saved(branchId);
  if (!demo) throw new Refuse('Chi nhánh này không có dữ liệu ảo');
  const list = (ids) => ids.join(',') || '0'; // toàn số do chính file này lưu
  const ings = list(demo.ingredients);
  const dishes = list(demo.dishes);
  const real = q.all(`SELECT DISTINCT d.name FROM dish_ingredients x JOIN dishes d ON d.id = x.dish_id WHERE x.ingredient_id IN (${ings}) AND x.dish_id NOT IN (${dishes})`);
  if (real.length) throw new Refuse(`Món bạn tự thêm đang dùng nguyên liệu ảo: ${real.map((d) => d.name).join(', ')}. Sửa công thức các món đó trước`);
  const ids = (sql) => q.all(sql).map((x) => x.id).filter(Boolean);
  const debts = list(ids(`SELECT DISTINCT debt_id AS id FROM ingredient_moves WHERE ingredient_id IN (${ings})`));
  const entries = list([
    ...demo.entries,
    ...ids(`SELECT DISTINCT entry_id AS id FROM ingredient_moves WHERE ingredient_id IN (${ings})`),
    ...ids(`SELECT DISTINCT entry_id AS id FROM sale_items WHERE dish_id IN (${dishes})`),
    ...ids(`SELECT id FROM money_entries WHERE debt_id IN (${debts})`),
  ]);
  if (q.get(`SELECT 1 FROM sale_items WHERE entry_id IN (${entries}) AND (dish_id IS NULL OR dish_id NOT IN (${dishes}))`)) {
    throw new Refuse('Có đơn bán món thật dính tới dữ liệu ảo, nên không tự xóa được');
  }
  tx(() => {
    q.run(`DELETE FROM ingredient_moves WHERE ingredient_id IN (${ings})`);
    q.run(`DELETE FROM sale_items WHERE entry_id IN (${entries})`);
    q.run(`DELETE FROM money_entries WHERE id IN (${entries})`);
    q.run(`DELETE FROM debts WHERE id IN (${debts})`);
    q.run(`DELETE FROM dish_ingredients WHERE dish_id IN (${dishes})`);
    q.run(`DELETE FROM dishes WHERE id IN (${dishes})`);
    q.run(`DELETE FROM ingredients WHERE id IN (${ings})`);
    q.run(`DELETE FROM book_log WHERE id IN (${list(demo.logs)})`);
    q.run('DELETE FROM meta WHERE key = ?', key(branchId));
  });
}
