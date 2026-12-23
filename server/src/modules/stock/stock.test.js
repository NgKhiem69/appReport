// Sổ tồn kho: giá vốn bình quân, trừ kho theo công thức, kiểm kê, xóa nhầm, quyền xem
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../../core/testing.js';
import { vnDateStr } from '../../core/time.js';

let t, admin, manager, staff, branch;
before(async () => {
  t = await startTestServer();
  [admin, manager, staff] = await Promise.all(['0900000000', '0900000001', '0900000002'].map(t.login));
  branch = t.q.get('SELECT id FROM branches').id;
});
after(() => t.close());

const today = vnDateStr();
const ago = (n) => new Date(new Date(today).getTime() - n * 86400000).toISOString().slice(0, 10);
const call = async (token, method, path, body) => {
  const r = await t.api(path, { token, method, body: body && { branch_id: branch, ...body } });
  assert.equal(r.status, 200, r.body?.error);
  return r.body;
};
const post = (path, body) => call(manager, 'POST', path, body);
const item = async (name) => (await call(manager, 'GET', '/stock')).ingredients.find((i) => i.name === name);
const cash = () => call(manager, 'GET', '/stock').then((d) => d.funds.find((f) => f.kind === 'cash').id);
const add = async (name, more = {}) => {
  await post('/stock/ingredients', { name, unit: 'g', buy_unit: 'kg', per_buy: 1000, ...more });
  return (await item(name)).id;
};

test('nhập 2 lần khác giá → giá vốn là bình quân; ghi bù ngày cũ vẫn đúng; xóa thì trở lại như trước', async () => {
  const id = await add('Cà phê');
  const fund_id = await cash();
  await post('/stock/purchases', { ingredient_id: id, qty: 1, total: 200000, fund_id });
  await post('/stock/purchases', { ingredient_id: id, qty: 3, total: 1000000, fund_id, date: ago(2) });
  let i = await item('Cà phê');
  assert.equal(i.qty, 4000);
  assert.equal(i.avg_cost, 300); // (200.000 + 1.000.000) / 4000 g
  const { moves } = await call(manager, 'GET', `/stock/moves?from=${ago(3)}&to=${today}`);
  await call(manager, 'DELETE', '/stock/moves/' + moves.find((m) => m.date === ago(2)).id);
  i = await item('Cà phê');
  assert.deepEqual([i.qty, i.avg_cost], [1000, 200]);
  // Tiền quỹ cũng trở lại: chỉ còn trừ lần nhập 200.000
  assert.equal((await call(admin, 'GET', '/money/funds?branch_id=' + branch)).funds[0].balance, -200000);
});

test('bán món tự trừ nguyên liệu, tính giá vốn; xóa đơn thì trả lại kho', async () => {
  const id = await add('Sữa', { unit: 'ml', buy_unit: 'hộp', qty: 2000, total: 70000 }); // 35đ/ml
  await post('/stock/dishes', { name: 'Latte', price: 45000, extra_cost: 1500, recipe: [{ ingredient_id: id, qty: 180 }] });
  const { dishes } = await call(manager, 'GET', '/stock/dishes');
  assert.equal(dishes[0].cost, 7800); // 180 × 35 + 1500
  assert.equal(dishes[0].profit, undefined); // quản lý không thấy lãi
  const sold = await call(admin, 'POST', '/money/sales', { items: [{ dish_id: dishes[0].id, qty: 2 }], fund_id: await cash() });
  assert.equal(sold.amount, 90000);
  assert.equal((await item('Sữa')).qty, 1640);
  const rep = await call(admin, 'GET', `/money/report?branch_id=${branch}&from=${today}&to=${today}`);
  assert.equal(rep.now.revenue, 90000);
  assert.equal(rep.now.cogs, 15600);
  assert.equal(rep.dishes[0].cost, 15600);
  const e = (await call(admin, 'GET', `/money/entries?branch_id=${branch}`)).entries.find((x) => x.kind === 'sale');
  assert.deepEqual(e.items, [{ name: 'Latte', qty: 2 }]);
  await call(admin, 'DELETE', `/money/entries/${e.id}?branch_id=${branch}`);
  assert.equal((await item('Sữa')).qty, 2000);
  // Đang dùng trong công thức thì không xóa được
  assert.equal((await t.api('/stock/ingredients/' + id, { token: manager, method: 'DELETE' })).status, 400);
});

test('kiểm kê cuối ngày chốt số thật, phần thiếu tính vào hao hụt; nhập bù trước đó không làm sai số đã đếm', async () => {
  const id = await add('Đường', { qty: 1000, total: 20000 });
  await post('/stock/waste', { ingredient_id: id, qty: 100, note: 'đổ' });
  await post('/stock/counts', { counts: [{ ingredient_id: id, qty: 850 }] });
  assert.equal((await item('Đường')).qty, 850);
  let moves = (await call(manager, 'GET', '/stock/moves')).moves.filter((m) => m.name === 'Đường');
  assert.deepEqual(moves.map((m) => [m.kind, m.qty, m.value]).slice(0, 2), [['count', -50, -1000], ['waste', -100, -2000]]);
  await post('/stock/purchases', { ingredient_id: id, qty: 1, total: 20000, fund_id: await cash() });
  assert.equal((await item('Đường')).qty, 850);
  // Đếm đầu ngày thì hàng nhập trong ngày cộng thêm vào
  await call(manager, 'DELETE', '/stock/moves/' + moves[0].id);
  await post('/stock/counts', { morning: true, counts: [{ ingredient_id: id, qty: 900 }] });
  assert.equal((await item('Đường')).qty, 1800);
  assert.equal((await t.api('/stock/purchases', { token: manager, method: 'POST', body: { ingredient_id: id, qty: 1, total: 1, date: ago(1), fund_id: await cash() } })).status, 400);
});

test('nhập ghi nợ: có công nợ, không trừ quỹ; đã trả một phần thì không xóa lần nhập được', async () => {
  const id = await add('Bột');
  const funds = () => call(admin, 'GET', '/money/funds?branch_id=' + branch).then((d) => d.funds[0].balance);
  const start = await funds();
  assert.equal((await t.api('/stock/purchases', { token: manager, method: 'POST', body: { ingredient_id: id, qty: 1, total: 30000, debt: true } })).status, 400);
  await post('/stock/purchases', { ingredient_id: id, qty: 1, total: 30000, debt: true, supplier: 'Đại lý A', due: today });
  assert.equal(await funds(), start);
  const debt = async () => (await call(admin, 'GET', '/money/debts?branch_id=' + branch)).debts[0];
  const d = await debt();
  assert.equal(d.left, 30000);
  assert.equal((await t.api(`/money/debts/${d.id}/pay`, { token: admin, method: 'POST', body: { branch_id: branch, amount: 40000, fund_id: await cash() } })).status, 400);
  await call(admin, 'POST', `/money/debts/${d.id}/pay`, { amount: 10000, fund_id: await cash() });
  assert.equal((await debt()).left, 20000);
  assert.equal(await funds(), start - 10000);
  const move = (await call(manager, 'GET', '/stock/moves')).moves.find((m) => m.name === 'Bột');
  assert.equal((await t.api('/stock/moves/' + move.id, { token: manager, method: 'DELETE' })).status, 400);
  const pay = (await call(admin, 'GET', '/money/entries?branch_id=' + branch)).entries.find((e) => e.kind === 'debt_out');
  await call(admin, 'DELETE', `/money/entries/${pay.id}?branch_id=${branch}`);
  await call(manager, 'DELETE', '/stock/moves/' + move.id);
  assert.equal(await debt(), undefined);
  assert.equal((await item('Bột')).qty, 0);
});

test('nhân viên chỉ thấy số lượng, không thấy giá; không sửa được kho; quản lý không vào được tài chính', async () => {
  const { ingredients, funds } = await call(staff, 'GET', '/stock');
  assert.ok(ingredients.length);
  assert.equal(funds, undefined);
  assert.deepEqual(Object.keys(ingredients[0]).sort(), ['expiry', 'id', 'low', 'name', 'qty', 'unit']);
  for (const p of ['/stock/moves', '/stock/dishes', '/hours/month', '/money/report']) assert.equal((await t.api(p, { token: staff })).status, 403, p);
  for (const p of ['/money/report', '/money/funds', '/money/entries', '/money/debts', '/money/log']) assert.equal((await t.api(p, { token: manager })).status, 403, p);
  // Quản lý gửi mã chi nhánh khác vẫn chỉ thấy chi nhánh của mình
  t.q.run("INSERT INTO branches (id, name) VALUES (99, 'Khác')");
  assert.equal((await t.api('/stock?branch_id=99', { token: manager })).body.ingredients.length, ingredients.length);
  assert.equal((await t.api('/stock?branch_id=99', { token: admin })).body.ingredients.length, 0);
  assert.equal((await t.api('/stock/moves/1?branch_id=99', { token: admin, method: 'DELETE' })).status, 400);
});

test('dữ liệu ảo: tạo ra số hợp lý, xóa thì sạch hẳn và không đụng số thật', async () => {
  const { addDemoStock, removeDemoStock } = await import('./demo.js');
  const user = t.q.get("SELECT id, name FROM users WHERE roles = 'admin'");
  const TABLES = ['ingredients', 'dishes', 'dish_ingredients', 'ingredient_moves', 'money_entries', 'sale_items', 'debts', 'meta'];
  const sizes = () => TABLES.map((x) => t.q.get(`SELECT COUNT(*) AS n FROM ${x}`).n);
  assert.throws(() => addDemoStock(branch, user), /đã có dữ liệu/); // kho đang có số thật
  t.q.run("INSERT INTO branches (id, name) VALUES (98, 'Thử')");
  const before = sizes();
  addDemoStock(98, user);
  const stock = (await t.api('/stock?branch_id=98', { token: admin })).body;
  assert.equal(stock.ingredients.length, 13);
  assert.ok(stock.ingredients.every((i) => i.qty > 0 && i.avg_cost > 0));
  assert.deepEqual(stock.ingredients.filter((i) => i.low).map((i) => i.name).sort(), ['Hộp pizza / hộp bánh', 'Trứng gà']);
  const dishes = (await t.api('/stock/dishes?branch_id=98', { token: admin })).body.dishes;
  assert.ok(dishes.length === 6 && dishes.every((d) => d.cost > 0 && d.profit > 0));
  assert.throws(() => addDemoStock(98, user));
  // Bán thử món ảo, trả thử khoản nợ ảo rồi mới xóa
  const sale = { branch_id: 98, items: [{ dish_id: dishes[0].id, qty: 2 }], fund_id: stock.funds[0].id, channel: 'tai_cho' };
  assert.equal((await t.api('/money/sales', { token: admin, method: 'POST', body: sale })).status, 200);
  const debt = (await t.api('/money/debts?branch_id=98', { token: admin })).body.debts[0];
  assert.equal((await t.api(`/money/debts/${debt.id}/pay`, { token: admin, method: 'POST', body: { branch_id: 98, amount: 1000, fund_id: stock.funds[0].id } })).status, 200);
  removeDemoStock(98);
  assert.deepEqual(sizes(), before);
  assert.throws(() => removeDemoStock(98), /không có dữ liệu ảo/);
});
