// Công tắc sổ theo chi nhánh: tắt thì ẩn, chặn và không nhắc; bật lại thì dữ liệu cũ còn nguyên
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './testing.js';
import { vnAt, vnDateStr } from './time.js';

let t, admin, manager, barista, cashier, b;
before(async () => {
  t = await startTestServer();
  [admin, manager, barista] = await Promise.all(['0900000000', '0900000001', '0900000002'].map(t.login));
  cashier = await t.login(t.q.get("SELECT phone FROM users WHERE roles LIKE '%cashier%'").phone);
  b = t.q.get('SELECT id FROM branches LIMIT 1').id;
});
after(() => t.close());

const set = (books, token = admin) => t.api('/branches/' + b, { token, method: 'PUT', body: { books } });
const me = async (token) => (await t.api('/auth/me', { token })).body.user.books[b];

test('mặc định bật hết, chỉ quản trị đổi được, sổ không gửi lên thì giữ nguyên', async () => {
  assert.deepEqual(await me(barista), { bar: true, quay: true, cash: true });
  assert.equal((await set({ bar: false }, manager)).status, 403);
  assert.equal((await set({ bar: false })).status, 200);
  assert.deepEqual(await me(barista), { bar: false, quay: true, cash: true });
  assert.deepEqual(await me(admin), { bar: false, quay: true, cash: true });
  await set({ bar: true });
});

test('tắt sổ bar: chặn mở và ghi, ẩn số đỏ và chuông; bật lại thì thấy đủ', async () => {
  const { sheet } = (await t.api('/stock/bar/sheet', { token: barista })).body;
  t.q.run("UPDATE stock_sheets SET status = 'submitted', submitted_at = ?, issues_json = ? WHERE code = ?", new Date().toISOString(), JSON.stringify([{ level: 'error', text: 'x' }]), sheet.code);
  t.q.run(
    "INSERT INTO notifications (ref, audience, branch_id, category, title, link, created_at) VALUES ('thu:bar', 'manager', ?, 'so_ton', 'Sổ bar', ?, ?)",
    b, '/so-ton-bar?s=' + sheet.code, new Date().toISOString(),
  );
  const seen = async () => ({
    todo: (await t.api('/todo', { token: manager })).body.bar,
    bell: (await t.api('/notifications', { token: manager })).body.items.some((n) => n.title === 'Sổ bar'),
    open: (await t.api('/stock/sheets/' + sheet.code, { token: manager })).status,
    book: (await t.api('/stock/bar/sheet', { token: barista })).status,
    quay: (await t.api('/stock/quay/sheet', { token: barista })).status,
  });
  const on = { todo: 1, bell: true, open: 200, book: 200, quay: 200 };
  assert.deepEqual(await seen(), on);
  await set({ bar: false });
  assert.deepEqual(await seen(), { todo: 0, bell: false, open: 403, book: 403, quay: 200 });
  assert.equal((await t.api('/stock/sheets/' + sheet.code, { token: barista, method: 'PUT', body: { lines: [] } })).status, 403);
  await set({ bar: true });
  assert.deepEqual(await seen(), on);
});

test('tắt thu ngân: không tạo ca chốt mới, chặn phiếu cũ, giữ dữ liệu', async () => {
  const { shifts } = (await t.api('/cash', { token: cashier })).body;
  assert.ok(shifts.length >= 4);
  const count = () => t.q.get('SELECT COUNT(*) AS n FROM cash_shifts').n;
  const n = count();
  await set({ cash: false });
  assert.equal((await t.api('/cash', { token: cashier })).body.shifts.length, 0);
  assert.equal((await t.api('/cash/' + shifts[0].code, { token: cashier })).status, 403);
  await t.api('/cash?date=2026-01-05', { token: cashier });
  assert.equal(count(), n);
  await set({ cash: true });
  assert.equal((await t.api('/cash/' + shifts[0].code, { token: cashier })).status, 200);
});

test('việc chạy mỗi phút: sổ đã tắt thì không mời, sổ đang bật vẫn mời', async () => {
  const { notificationTick } = await import('../modules/notifications/events.js');
  const { userContext } = await import('../modules/assistant/context.js');
  await set({ bar: false, cash: false });
  t.q.run('DELETE FROM notifications');
  t.q.run("UPDATE stock_sheets SET status = 'draft'"); // test trước đã gửi sổ hôm nay
  const night = vnAt(vnDateStr(), '23:40'); // sổ tồn và ca chốt 18h-24h đều đang mở
  await notificationTick(night);
  const refs = () => t.q.all('SELECT ref, title FROM notifications').map((x) => x.ref.split(':')[0] + (/bar/i.test(x.title) ? ' bar' : ''));
  assert.ok(refs().includes('stock-open'));
  assert.ok(!refs().includes('stock-open bar') && !refs().includes('cash-open'));
  const boss = { id: 1, name: 'A', roles: ['manager'], branch_id: b };
  assert.match(userContext(boss, night), /Thu ngân \(chốt ca\): chi nhánh này đang tắt/);
  await set({ bar: true, cash: true });
  await notificationTick(night);
  assert.ok(refs().includes('stock-open bar') && refs().includes('cash-open'));
});
