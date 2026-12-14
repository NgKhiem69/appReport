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

test('kiểm tra lỗi ngay khi nhập: két thiếu, đồ khô thừa, số lẻ', async () => {
  const its = (await items()).map((x, i) => (i === 1 ? { ...x, actual: 99 } : x));
  const r = await t.api(`/cash/${c2}/check`, {
    token: cashier,
    method: 'POST',
    body: { money: { cash_sales: 900000, transfer: 100500, closing_cash: 7165000 }, items: its },
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.cash_diff, -36000); // 6.301.000 + 900.000 − 7.165.000
  assert.equal(r.body.mismatch, 'lech_tien_do_kho');
  const texts = r.body.issues.map((i) => i.text).join('\n');
  assert.match(texts, /Két thiếu 36\.000đ/);
  assert.match(texts, /thừa 80/); // tồn đầu lấy từ ca trước 19 + 0 − 99
  assert.match(texts, /Chuyển khoản .*số lẻ/);
});

test('phiếu lệch: phải ghi lý do mới gửi được, quản lý thấy số phiếu chờ', async () => {
  const body = { money: { cash_sales: 900000, transfer: 100000, closing_cash: 7165000 }, items: await items() };
  const noNote = await t.api(`/cash/${c2}/submit`, { token: cashier, method: 'POST', body });
  assert.equal(noNote.status, 400);
  const ok = await t.api(`/cash/${c2}/submit`, { token: cashier, method: 'POST', body: { ...body, note: 'Trả thiếu tiền thối' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.closing.mismatch, 'lech_tien');
  assert.equal(ok.body.closing.ai_status, 'skipped'); // test không bật AI
  assert.equal((await t.api('/cash/pending-count', { token: manager })).body.count, 1);
  const list = (await t.api('/cash', { token: manager })).body.shifts.find((x) => x.code === c2);
  assert.equal(list.mismatch, 'lech_tien');
});

test('yêu cầu sửa: bắt buộc lý do, thu ngân sửa được tới hạn dù đã hết giờ ca', async () => {
  const sid = t.q.get('SELECT id FROM sessions WHERE code = ?', c2).id;
  const ago = (m) => new Date(Date.now() - m * 60000).toISOString();
  t.q.run('UPDATE sessions SET deadline_at = ?, closes_at = ? WHERE id = ?', ago(3), ago(1), sid); // ca đã hết giờ
  assert.equal((await t.api('/cash/' + c2, { token: cashier })).body.can_edit, false);
  const noNote = await t.api(`/cash/${c2}/confirm`, { token: manager, method: 'POST', body: { action: 'reopen' } });
  assert.equal(noNote.status, 400);
  const fix = await t.api(`/cash/${c2}/confirm`, { token: manager, method: 'POST', body: { action: 'reopen', note: 'Đếm lại két', hours: 6 } });
  assert.ok(fix.body.closing.fix_deadline);
  assert.equal((await t.api('/cash/' + c2, { token: cashier })).body.can_edit, true);
  const again = await t.api(`/cash/${c2}/submit`, {
    token: cashier,
    method: 'POST',
    body: { money: { cash_sales: 900000, transfer: 100000, closing_cash: 7201000 }, items: await items(), cash_counts: { 500000: 14, 200000: 1, 1000: 1, 7: 3 } },
  });
  assert.equal(again.status, 200, again.body.error);
  assert.equal(again.body.closing.mismatch, 'khop');
  assert.equal(again.body.closing.edit_count, 1);
  assert.deepEqual(again.body.closing.cash_counts, { 1000: 1, 200000: 1, 500000: 14 }); // bỏ mệnh giá không hợp lệ
  assert.equal((await t.api('/cash/pending-count', { token: manager })).body.count, 0);
});
