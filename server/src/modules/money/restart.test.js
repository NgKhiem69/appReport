// Làm lại phần tiền: tiền về 0, món và kho giữ nguyên, chi nhánh khác không bị đụng
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../../core/testing.js';
import { vnDateStr } from '../../core/time.js';

let t, admin, user;
before(async () => {
  t = await startTestServer();
  admin = await t.login('0900000000');
  user = t.q.get("SELECT id, name FROM users WHERE roles = 'admin'");
});
after(() => t.close());

const call = async (method, path, body) => {
  const r = await t.api(path, { token: admin, method, body });
  assert.equal(r.status, 200, r.body?.error);
  return r.body;
};

test('làm lại số tiền: thu chi, nợ, quỹ, lãi về 0; món, tồn kho, giá vốn giữ nguyên', async () => {
  const { addDemoStock, removeDemoStock } = await import('../stock/demo.js');
  const { restartMoney } = await import('./restart.js');
  const today = vnDateStr();
  for (const id of [98, 99]) {
    t.q.run('INSERT INTO branches (id, name) VALUES (?, ?)', id, 'Thử ' + id);
    addDemoStock(id, user);
    const { funds } = await call('GET', '/money/funds?branch_id=' + id);
    const { dishes } = await call('GET', '/stock/dishes?branch_id=' + id);
    await call('POST', '/money/sales', { branch_id: id, items: [{ dish_id: dishes[0].id, qty: 2 }], fund_id: funds[0].id, channel: 'tai_cho' });
    await call('POST', `/money/funds/${funds[1].id}/adjust`, { branch_id: id, balance: 5000000, how: 'opening' });
    t.q.run('INSERT INTO work_hours (branch_id, user_id, user_name, date, hours, rate) VALUES (?, ?, ?, ?, 8, 25000)', id, user.id, user.name, today);
  }
  const stock = async (id) => (await call('GET', '/stock?branch_id=' + id)).ingredients.map((i) => [i.name, i.qty, Math.round(i.avg_cost * 100)]);
  const costs = async (id) => (await call('GET', '/stock/dishes?branch_id=' + id)).dishes.map((d) => [d.name, d.price, Math.round(d.cost)]);
  const report = (id) => call('GET', `/money/report?branch_id=${id}&all=1`);
  const [stockWas, costsWas, otherWas] = [await stock(98), await costs(98), await report(99)];

  restartMoney(98, user);
  let r = await report(98);
  assert.deepEqual([r.now.revenue, r.now.cogs, r.now.expense, r.now.loss, r.now.purchases, r.payable], [0, 0, 0, 0, 0, 0]);
  assert.equal(r.now.labor, 200000); // giờ công chưa xóa vẫn trừ vào lãi
  assert.ok(r.funds.every((f) => f.balance === 0));
  assert.deepEqual(await stock(98), stockWas);
  assert.deepEqual(await costs(98), costsWas);
  assert.deepEqual(await report(99), otherWas);

  restartMoney(98, user, { hours: true });
  r = await report(98);
  assert.equal(r.now.profit, 0);

  // Ghi số thật tiếp được, và lệnh xóa dữ liệu ảo không đụng tới nữa
  const { funds } = await call('GET', '/money/funds?branch_id=98');
  const { dishes } = await call('GET', '/stock/dishes?branch_id=98');
  await call('POST', '/money/sales', { branch_id: 98, items: [{ dish_id: dishes[0].id, qty: 1 }], fund_id: funds[0].id, channel: 'tai_cho' });
  r = await report(98);
  assert.deepEqual([r.now.revenue, r.now.cogs], [dishes[0].price, Math.round(dishes[0].cost)]);
  assert.throws(() => removeDemoStock(98), /không có dữ liệu ảo/);
});
