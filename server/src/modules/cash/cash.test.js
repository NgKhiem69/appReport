// Chốt ca thu ngân: gửi, khóa sau khi gửi, trả lại, xác nhận, tự lấy số ca trước
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../../core/testing.js';

let t, cashier, manager, barista, c1, c2;
before(async () => {
  t = await startTestServer();
  [cashier, manager, barista] = await Promise.all(['0900000004', '0900000001', '0900000002'].map(t.login));
  const [s1, s2] = t.q.all(
    'SELECT s.* FROM sessions s JOIN slots sl ON sl.id = s.slot_id WHERE sl.cash_close = 1 ORDER BY s.opens_at LIMIT 2',
  );
  t.openSession(s1.id, 20);
  t.openSession(s2.id, 10);
  [c1, c2] = [s1.code, s2.code];
});
after(() => t.close());

const MONEY = { opening_cash: 2000000, cash_sales: 4301000, transfer: 4780000, closing_cash: 6301000 };
const items = async () =>
  (await t.api('/cash/' + c1, { token: cashier })).body.closing.items.map((it, i) => ({ id: it.id, opening: 20 + i, imported: i === 0 ? 5 : null, actual: 18 + i }));

test('chỉ thu ngân / quản lý vào được mục Thu ngân', async () => {
  assert.equal((await t.api('/cash', { token: barista })).status, 403);
  assert.equal((await t.api('/cash', { token: cashier })).status, 200);
});

test('gửi thiếu thông tin bị chặn, đủ thì gửi được và két khớp', async () => {
  const bad = await t.api(`/cash/${c1}/submit`, { token: cashier, method: 'POST', body: { money: { opening_cash: 1 }, items: await items() } });
  assert.equal(bad.status, 400);
  const ok = await t.api(`/cash/${c1}/submit`, { token: cashier, method: 'POST', body: { money: MONEY, items: await items() } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.closing.status, 'submitted');
  assert.equal(ok.body.closing.cash_diff, 0);
  assert.equal(ok.body.closing.items[0].sold, 7); // 20 + 5 − 18
});

test('đã gửi thì thu ngân không sửa được và không tự xác nhận', async () => {
  assert.equal((await t.api('/cash/' + c1, { token: cashier, method: 'PUT', body: { money: {}, items: [] } })).status, 400);
  assert.equal((await t.api(`/cash/${c1}/confirm`, { token: cashier, method: 'POST', body: { stock_match: true } })).status, 403);
});

test('quản lý trả lại → thu ngân gửi lại → quản lý xác nhận', async () => {
  const back = await t.api(`/cash/${c1}/confirm`, { token: manager, method: 'POST', body: { action: 'reopen', note: 'sửa snack' } });
  assert.equal(back.body.closing.status, 'draft');
  await t.api(`/cash/${c1}/submit`, { token: cashier, method: 'POST', body: { money: MONEY, items: await items() } });
  const noNote = await t.api(`/cash/${c1}/confirm`, { token: manager, method: 'POST', body: { stock_match: false } });
  assert.equal(noNote.status, 400);
  const ok = await t.api(`/cash/${c1}/confirm`, { token: manager, method: 'POST', body: { stock_match: true } });
  assert.equal(ok.body.closing.status, 'confirmed');
  assert.equal(ok.body.closing.stock_match, 1);
});

test('ca sau tự lấy tiền đầu ca và tồn đầu từ ca trước, thu ngân không sửa được', async () => {
  const d = (await t.api('/cash/' + c2, { token: cashier })).body.closing;
  assert.equal(d.money.opening_cash, 6301000);
  assert.equal(d.items[0].opening, 18);
  const saved = await t.api('/cash/' + c2, { token: cashier, method: 'PUT', body: { money: { opening_cash: 1, cash_sales: 100000 }, items: [] } });
  assert.equal(saved.body.closing.money.opening_cash, 6301000);
  assert.equal(saved.body.closing.expected_cash, 6401000);
});
