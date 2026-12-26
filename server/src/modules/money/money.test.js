// Tài chính và chấm công: lãi lỗ không tính trùng, số dư quỹ, lương theo giờ, nhắc nhở, xóa chi nhánh
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../../core/testing.js';
import { vnDateStr, vnAt } from '../../core/time.js';

let t, admin, manager, branch, nv, funds;
const today = vnDateStr();
const yesterday = new Date(new Date(today).getTime() - 86400000).toISOString().slice(0, 10);
before(async () => {
  t = await startTestServer();
  [admin, manager] = await Promise.all(['0900000000', '0900000001'].map(t.login));
  branch = t.q.get('SELECT id FROM branches').id;
  nv = t.q.get("SELECT id FROM users WHERE phone = '0900000002'").id;
  funds = Object.fromEntries((await get('/money/funds')).funds.map((f) => [f.kind, f.id]));
});
after(() => t.close());

const call = async (method, path, body, token = admin) => {
  const r = await t.api(path, { token, method, body: { branch_id: branch, ...body } });
  assert.equal(r.status, 200, r.body?.error);
  return r.body;
};
const get = async (path, token = admin) => {
  const r = await t.api(path + (path.includes('?') ? '&' : '?') + 'branch_id=' + branch, { token });
  assert.equal(r.status, 200, r.body?.error);
  return r.body;
};
const balance = async (kind) => (await get('/money/funds')).funds.find((f) => f.kind === kind).balance;

test('lãi lỗ: lương tính theo giờ công, trả lương và chuyển quỹ chỉ là dòng tiền', async () => {
  await call('PUT', `/hours/rates/${nv}`, { rate: 30000 });
  await call('PUT', '/hours/day', { rows: [{ user_id: nv, hours: 8, ot: 2 }] }, manager); // 8 + 2 × 1,5 = 11 giờ
  await call('POST', '/money/sales', { amount: 2000000, fund_id: funds.pos, channel: 'mang_di' });
  await call('POST', '/money/entries', { kind: 'expense', category: 'Điện, nước, internet', amount: 300000, fund_id: funds.cash });
  await call('POST', '/money/entries', { kind: 'income', category: 'Bán phế liệu', amount: 50000, fund_id: funds.cash });
  await call('POST', '/money/transfers', { from_id: funds.pos, to_id: funds.bank, amount: 1000000, fee: 20000 });
  await call('POST', '/hours/pay', { user_id: nv, amount: 100000, fund_id: funds.bank, advance: true });

  const { now, series, expenses } = await get(`/money/report?from=${today}&to=${today}`);
  assert.equal(now.labor, 330000);
  assert.equal(now.expense, 320000); // chi phí + phí chuyển
  assert.equal(now.no_dish, 2000000);
  assert.equal(now.profit, 2000000 + 50000 - 320000 - 330000);
  assert.equal(now.cash_in - now.cash_out, 2000000 + 50000 - 300000 - 20000 - 100000);
  assert.deepEqual(series, [{ key: today, revenue: 2050000, cost: 650000, cash_in: 2050000, cash_out: 420000 }]);
  assert.deepEqual(expenses.map((e) => e.category), ['Điện, nước, internet', 'Phí chuyển tiền']);
  assert.deepEqual([await balance('pos'), await balance('bank'), await balance('cash')], [1000000, 880000, -250000]);
});

test('lương tháng: đã trả, còn lại; đổi mức chỉ tính từ ngày chọn; quản lý không thấy tiền', async () => {
  const row = async (token) => (await get('/hours/month', token)).rows.find((x) => x.user_id === nv);
  const a = await row(admin);
  assert.deepEqual([a.hours, a.ot, a.earned, a.paid, a.left], [8, 2, 330000, 100000, 230000]);
  await call('PUT', '/hours/day', { date: yesterday, rows: [{ user_id: nv, hours: 10 }] }, manager);
  await call('PUT', `/hours/rates/${nv}`, { rate: 40000, from: today });
  const rates = t.q.all('SELECT rate FROM work_hours WHERE user_id = ? ORDER BY date', nv).map((x) => x.rate);
  assert.deepEqual(rates, [30000, 40000]);
  assert.deepEqual(Object.keys(await row(manager)).sort(), ['days', 'hours', 'name', 'ot', 'user_id']);
  assert.equal((await get('/hours/month', manager)).funds, undefined);
  assert.equal((await t.api(`/hours/rates/${nv}`, { token: manager, method: 'PUT', body: { rate: 1 } })).status, 403);
  assert.equal((await t.api('/hours/pay', { token: manager, method: 'POST', body: { user_id: nv, amount: 1 } })).status, 403);
  assert.equal((await t.api('/hours/day', { token: manager, method: 'PUT', body: { rows: [{ user_id: nv, hours: 20, ot: 5 }] } })).status, 400);
  await call('PUT', '/hours/day', { date: yesterday, rows: [{ user_id: nv, hours: 0 }] }, manager);
  assert.equal(t.q.get('SELECT COUNT(*) AS n FROM work_hours').n, 1);
});

test('sửa số dư quỹ: sửa số đầu kỳ không vào báo cáo, ghi chênh lệch thì vào', async () => {
  await call('POST', `/money/funds/${funds.cash}/adjust`, { balance: 500000, how: 'opening' });
  assert.equal(await balance('cash'), 500000);
  const before = (await get('/money/report')).now.profit;
  await call('POST', `/money/funds/${funds.cash}/adjust`, { balance: 480000, how: 'diff' });
  assert.equal(await balance('cash'), 480000);
  assert.equal((await get('/money/report')).now.profit, before - 20000);
});

test('báo cáo: từ trước đến nay, tiền nợ và mục tiêu cho trang Tổng quan', async () => {
  const day = await get(`/money/report?from=${today}&to=${today}`);
  const all = await get('/money/report?all=1');
  assert.equal(all.to, today);
  assert.equal(all.now.revenue, day.now.revenue);
  assert.equal(all.before.revenue, 0);
  t.q.run("INSERT INTO branches (id, name) VALUES (97, 'Chưa có số')");
  const first = async (id, all) => (await t.api(`/money/report?branch_id=${id}&all=${all}`, { token: admin })).body.from;
  assert.equal(await first(97, 'rieng'), today);
  assert.equal(await first(97, 'chung'), all.from); // cộng nhiều chi nhánh thì cùng tính từ ngày sớm nhất
  assert.equal(day.payable, 0);
  await call('POST', '/money/debts', { direction: 'payable', partner: 'Nhà cung cấp thử', amount: 700000 });
  const after = await get('/money/report?all=1');
  assert.equal(after.payable, 700000);
  assert.equal(after.now.profit, all.now.profit); // nợ không phải chi phí
  assert.deepEqual(after.funds.map((f) => f.kind), ['cash', 'bank', 'pos', 'app']);
  assert.equal((await t.api(`/money/report?branch_id=${branch}&from=2020-01-01&to=${today}`, { token: admin })).status, 400);
});

test('từ chối số liệu sai', async () => {
  const bad = async (path, body) => assert.equal((await t.api(path, { token: admin, method: 'POST', body: { branch_id: branch, ...body } })).status, 400, JSON.stringify(body));
  await bad('/money/sales', { fund_id: funds.cash });
  await bad('/money/sales', { fund_id: 9999, amount: 1000 });
  await bad('/money/sales', { fund_id: funds.cash, amount: 1000, date: '2099-01-01' });
  await bad('/money/entries', { kind: 'expense', category: 'x', amount: -5, fund_id: funds.cash });
  await bad('/money/transfers', { from_id: funds.cash, to_id: funds.cash, amount: 1000 });
  await bad('/money/transfers', { from_id: funds.cash, to_id: funds.bank, amount: 1000, fee: 1000 });
});

test('chuông: mỗi sáng báo 1 lần, tiền chỉ báo quản trị, kho báo cả quản lý', async () => {
  const { alertTick } = await import('./alerts.js');
  await call('PUT', '/money/settings', { revenue_goal: 0, cogs_pct: 38, labor_pct: 25, low_cash: 1000000, expiry_days: 7 });
  await call('POST', '/stock/ingredients', { name: 'Ly', unit: 'cái', min_qty: 50, qty: 10, total: 5000 });
  alertTick(vnAt(today, '07:59'));
  const count = () => t.q.get("SELECT COUNT(*) AS n FROM notifications WHERE category = 'so_sach'").n;
  assert.equal(count(), 0);
  alertTick(vnAt(today, '08:00'));
  const n = count();
  alertTick(vnAt(today, '09:00'));
  assert.equal(count(), n);
  const titles = async (token) => (await t.api('/notifications', { token })).body.items.filter((x) => x.category === 'so_sach').map((x) => x.title.split(' · ')[0]);
  assert.deepEqual(await titles(manager), ['Nguyên liệu sắp hết']);
  assert.ok((await titles(admin)).includes('Tiền mặt sắp hết'));
});

test('xóa chi nhánh dọn sạch sổ sách của nó', async () => {
  t.q.run("INSERT INTO branches (id, name) VALUES (50, 'Giữ lại')");
  const name = t.q.get('SELECT name FROM branches WHERE id = ?', branch).name;
  assert.ok((await t.api(`/branches/${branch}/contents`, { token: admin })).body.books > 0);
  const r = await t.api('/branches/' + branch, { token: admin, method: 'DELETE', body: { staff: 'delete', confirm: name } });
  assert.equal(r.status, 200, r.body.error);
  for (const x of ['money_entries', 'debts', 'funds', 'dishes', 'ingredients', 'ingredient_moves', 'work_hours', 'book_settings', 'book_log', 'pay_rates']) {
    assert.equal(t.q.get(`SELECT COUNT(*) AS n FROM ${x} WHERE ${x === 'pay_rates' ? '1' : 'branch_id = ' + branch}`).n, 0, x);
  }
  assert.deepEqual(t.q.all('PRAGMA foreign_key_check'), []);
});
