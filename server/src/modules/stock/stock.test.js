// Sổ tồn bar / quầy: tồn đầu lấy từ hôm trước, sai sót vẫn gửi được, quản lý nhận thông báo
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../../core/testing.js';

let t, manager, barista, cashier, server;
before(async () => {
  t = await startTestServer();
  [manager, barista, server, cashier] = await Promise.all(['0900000001', '0900000002', '0900000003', '0900000004'].map(t.login));
});
after(() => t.close());

const open = (code) => {
  const ago = new Date(Date.now() - 10 * 60000).toISOString();
  const later = new Date(Date.now() + 60 * 60000).toISOString();
  t.q.run('UPDATE stock_sheets SET opens_at = ?, deadline_at = ?, closes_at = ? WHERE code = ?', ago, later, later, code);
};
const sheet = async (date, token = barista, book = 'bar') => (await t.api(`/stock/${book}/sheet?date=${date}`, { token })).body;

test('chỉ đúng vai trò vào được sổ: bar = pha chế, quầy = thu ngân', async () => {
  assert.equal((await t.api('/stock/bar/sheet', { token: server })).status, 403);
  assert.equal((await t.api('/stock/quay/sheet', { token: barista })).status, 403);
  assert.equal((await t.api('/stock/quay/sheet', { token: cashier })).status, 200);
  const d = await sheet('2026-12-01');
  assert.equal(d.sheet.lines[0].name, 'Đường trắng');
  assert.equal(d.sheet.lines.find((l) => l.name === 'Sữa tươi').brand, 'Mlekovita');
  assert.equal((await sheet('2026-12-01', cashier, 'quay')).sheet.lines[0].name, 'Ly tím 700ml');
});

test('ngày 1: tồn cuối khác đầu + nhập − xuất → báo sai, vẫn gửi được', async () => {
  const d = await sheet('2026-12-01');
  open(d.sheet.code);
  const [a, b] = d.sheet.lines;
  const lines = [
    { item_id: a.item_id, opening: 10, imported: 5, exported: 2, closing: 13 },
    { item_id: b.item_id, opening: '7,5', imported: '', exported: 1, closing: 6 }, // 7,5 − 1 = 6,5 ≠ 6
  ];
  const check = await t.api(`/stock/sheets/${d.sheet.code}/check`, { token: barista, method: 'POST', body: { lines } });
  assert.deepEqual(check.body.issues.filter((i) => i.level === 'error').map((i) => i.code), ['cuoi_lech']);
  const sent = await t.api(`/stock/sheets/${d.sheet.code}/submit`, { token: barista, method: 'POST', body: { lines } });
  assert.equal(sent.status, 200, sent.body.error);
  assert.equal(sent.body.sheet.status, 'submitted');
  assert.equal(sent.body.sheet.error_count, 1);
  assert.match(sent.body.sheet.issues[0].text, /7,5 \+ nhập 0 − xuất 1 = 6,5 nhưng ghi tồn cuối 6/);
  // Đã gửi thì nhân viên không sửa được
  assert.equal((await t.api('/stock/sheets/' + d.sheet.code, { token: barista, method: 'PUT', body: { lines } })).status, 400);
});

test('ngày 2: tồn đầu tự lấy tồn cuối hôm trước; ghi 14 thay vì 13 → báo quản lý, nhân viên không thấy lỗi', async () => {
  const d = await sheet('2026-12-02');
  const a = d.sheet.lines[0];
  assert.equal(a.opening, 13);
  assert.equal(a.prev_closing, 13);
  open(d.sheet.code);
  const lines = [{ item_id: a.item_id, opening: 14, imported: 0, exported: 1, closing: 13 }];
  const sent = await t.api(`/stock/sheets/${d.sheet.code}/submit`, { token: barista, method: 'POST', body: { lines } });
  assert.equal(sent.status, 200, sent.body.error);
  const errs = sent.body.sheet.issues.filter((i) => i.level === 'error');
  assert.deepEqual(errs.map((i) => i.text), ['Đường trắng: tồn đầu 14 nhưng tồn cuối hôm trước 13']);

  const mine = (await t.api('/notifications', { token: manager })).body;
  const n = mine.items.find((x) => x.link.includes(d.sheet.code) && x.category === 'so_ton');
  assert.ok(n, 'quản lý có thông báo');
  assert.equal(n.needs_action, true);
  assert.match(n.body, /sai sót/);
  assert.ok(mine.unseen >= 1);
  for (const token of [barista, cashier, server]) {
    const items = (await t.api('/notifications', { token })).body.items;
    assert.ok(!items.some((x) => x.link.includes(d.sheet.code) && /sai sót/.test(x.body)), 'nhân viên không thấy lỗi');
  }

  // Xác nhận: phiếu có sai sót phải ghi cách xử lý
  assert.equal((await t.api(`/stock/sheets/${d.sheet.code}/confirm`, { token: manager, method: 'POST', body: {} })).status, 400);
  const ok = await t.api(`/stock/sheets/${d.sheet.code}/confirm`, { token: manager, method: 'POST', body: { note: 'Đếm lại, đúng 13' } });
  assert.equal(ok.body.sheet.status, 'confirmed');
  const after = (await t.api('/notifications', { token: manager })).body.items.find((x) => x.id === n.id);
  assert.equal(after.handled, true);
  // Đánh dấu đã xem
  const seen = await t.api('/notifications/seen', { token: manager, method: 'POST', body: { ids: [n.id] } });
  assert.equal(seen.body.items.find((x) => x.id === n.id).seen, true);
});

test('quản lý yêu cầu sửa → người nhập nhận thông báo và sửa được trong hạn', async () => {
  const d = await sheet('2026-12-01', manager);
  const r = await t.api(`/stock/sheets/${d.sheet.code}/confirm`, { token: manager, method: 'POST', body: { action: 'reopen', note: 'Sửa dòng đường nước', hours: 2 } });
  assert.equal(r.body.sheet.status, 'draft');
  const items = (await t.api('/notifications', { token: barista })).body.items;
  assert.ok(items.some((x) => x.title.startsWith('Cần sửa Sổ tồn bar 01/12') && /Sửa dòng đường nước/.test(x.body)));
  assert.equal((await t.api('/stock/sheets/' + d.sheet.code, { token: barista, method: 'PUT', body: { lines: [] } })).status, 200);
});

test('đến giờ nhập: chuông mời đúng vai trò (bar → pha chế, quầy → thu ngân)', async () => {
  const { notificationTick } = await import('../notifications/events.js');
  const { currentSheetDate } = await import('./service.js');
  await t.api('/stock/bar/sheet', { token: barista });
  await t.api('/stock/quay/sheet', { token: cashier });
  const date = currentSheetDate();
  t.q.run('UPDATE stock_sheets SET opens_at = ?, closes_at = ? WHERE date = ?', new Date(Date.now() - 60000).toISOString(), new Date(Date.now() + 3600000).toISOString(), date);
  await notificationTick();
  const titles = async (token) => (await t.api('/notifications', { token })).body.items.map((x) => x.title);
  assert.ok((await titles(barista)).some((x) => x.startsWith('Mời nhập Sổ tồn bar')));
  assert.ok(!(await titles(barista)).some((x) => x.startsWith('Mời nhập Sổ tồn quầy')));
  assert.ok((await titles(cashier)).some((x) => x.startsWith('Mời nhập Sổ tồn quầy')));
  assert.ok(!(await titles(server)).some((x) => x.includes('Sổ tồn')));
  assert.ok(!(await titles(manager)).some((x) => x.startsWith('Mời nhập')), 'quản lý không nhận lời mời của nhân viên');
});

test('quản lý thêm / sửa / tắt món trong sổ', async () => {
  const add = await t.api('/stock/bar/items', { token: manager, method: 'POST', body: { name: 'Trà sen', grp: 'Trà', brand: 'Mixtea' } });
  assert.equal(add.status, 200, add.body.error);
  const items = (await t.api('/stock/bar/items', { token: manager })).body.items;
  const tra = items.filter((i) => i.grp === 'Trà');
  assert.equal(tra.at(-1).name, 'Trà sen');
  assert.equal(items.at(-1).name, 'Trà sen');
  assert.equal((await t.api('/stock/bar/items', { token: barista, method: 'POST', body: { name: 'x' } })).status, 403);
  await t.api('/stock/items/' + add.body.item.id, { token: manager, method: 'PUT', body: { name: 'Trà sen vàng' } });
  await t.api('/stock/items/' + add.body.item.id, { token: manager, method: 'DELETE' });
  assert.ok(!(await t.api('/stock/bar/items', { token: manager })).body.items.some((i) => i.name.startsWith('Trà sen')));
});

test('quản lý đổi tên nhóm gõ nhầm → mọi món trong nhóm đổi theo; nhân viên không đổi được', async () => {
  const r = await t.api('/stock/quay/groups', { token: manager, method: 'PUT', body: { from: 'Túi', to: 'Túi nilon' } });
  assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.changed, 4);
  const items = (await t.api('/stock/quay/items', { token: manager })).body.items;
  assert.equal(items.filter((i) => i.grp === 'Túi nilon').length, 4);
  assert.ok(!items.some((i) => i.grp === 'Túi'));
  assert.equal((await t.api('/stock/quay/groups', { token: cashier, method: 'PUT', body: { from: 'Giấy', to: 'X' } })).status, 403);
  assert.equal((await t.api('/stock/quay/groups', { token: manager, method: 'PUT', body: { from: 'Không có', to: 'X' } })).status, 404);
  assert.equal((await t.api('/stock/quay/groups', { token: manager, method: 'PUT', body: { from: 'Giấy', to: ' ' } })).status, 400);
});
