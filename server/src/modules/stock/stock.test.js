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

test('sổ bar: pha chế; sổ quầy: mọi nhân viên; danh mục theo sổ giấy, 2 sổ không trùng món', async () => {
  assert.equal((await t.api('/stock/bar/sheet', { token: server })).status, 403);
  for (const token of [barista, server, cashier]) assert.equal((await t.api('/stock/quay/sheet', { token })).status, 200);
  const d = await sheet('2026-12-01');
  assert.equal(d.sheet.lines[0].name, 'Đường trắng');
  assert.equal(d.sheet.lines.find((l) => l.name === 'Sữa tươi').brand, 'Mlekovita');
  const quay = (await sheet('2026-12-01', cashier, 'quay')).sheet.lines.map((l) => l.name);
  assert.equal(quay.length, 27);
  assert.deepEqual([quay[0], quay.at(-1)], ['Ly tím 700ml', 'Vim']);
  const bar = d.sheet.lines.map((l) => l.name);
  // Sổ bar dừng ở dòng 46 (Trà olong Shan Lài): đồ ăn vặt, đồ chiên, nước - bia đã bỏ
  assert.equal(bar.length, 46);
  assert.equal(bar.at(-1), 'Trà olong Shan Lài');
  assert.ok(!bar.includes('Hạt dưa') && !bar.includes('Mandu bibigo') && !bar.includes('Bia corona'));
  assert.ok(!bar.some((n) => quay.includes(n)), 'không trùng món');
});

test('ngày 1 (chưa có sổ trước): ghi tồn đầu, nhập, tồn cuối → app tự tính xuất; cuối nhiều hơn đầu + nhập → báo sai, vẫn gửi được', async () => {
  const d = await sheet('2026-12-01');
  open(d.sheet.code);
  const [a, b] = d.sheet.lines;
  const lines = [
    { item_id: a.item_id, opening: 10, imported: 5, closing: 13, exported: 99 }, // xuất gửi lên bị bỏ qua
    { item_id: b.item_id, opening: '7,5', imported: '', closing: 9 },
  ];
  const check = await t.api(`/stock/sheets/${d.sheet.code}/check`, { token: barista, method: 'POST', body: { lines } });
  assert.deepEqual(check.body.issues.filter((i) => i.level === 'error').map((i) => i.code), ['xuat_am']);
  assert.equal(check.body.lines.find((l) => l.item_id === a.item_id).exported, 2);
  const sent = await t.api(`/stock/sheets/${d.sheet.code}/submit`, { token: barista, method: 'POST', body: { lines } });
  assert.equal(sent.status, 200, sent.body.error);
  assert.equal(sent.body.sheet.status, 'submitted');
  assert.equal(sent.body.sheet.lines[0].exported, 2);
  assert.equal(sent.body.sheet.lines[1].exported, -1.5);
  assert.equal(sent.body.sheet.error_count, 1);
  assert.match(sent.body.sheet.issues[0].text, /tồn cuối 9 nhiều hơn tồn đầu 7,5 \+ nhập 0/);
  // Gửi rồi nhân viên vẫn sửa được bình thường; lần sửa được ghi lại
  lines[1].closing = 7;
  const fix = await t.api('/stock/sheets/' + d.sheet.code, { token: barista, method: 'PUT', body: { lines } });
  assert.equal(fix.status, 200, fix.body.error);
  assert.equal(fix.body.sheet.error_count, 0);
  assert.equal(fix.body.sheet.changes[0].user_name, 'Trần Thanh Tân');
  assert.ok(fix.body.sheet.changes[0].changes.some((c) => c.field === 'closing' && c.from === 9 && c.to === 7));
});

test('ngày 2: tồn đầu tự lấy tồn cuối hôm trước, nhân viên không sửa được tồn đầu; chỉ ghi nhập + tồn cuối', async () => {
  const d = await sheet('2026-12-02');
  const a = d.sheet.lines[0];
  assert.equal(a.opening, 13);
  assert.equal(a.prev_closing, 13);
  open(d.sheet.code);
  const lines = [{ item_id: a.item_id, opening: 14, imported: '', closing: 11 }];
  const sent = await t.api(`/stock/sheets/${d.sheet.code}/submit`, { token: barista, method: 'POST', body: { lines } });
  assert.equal(sent.status, 200, sent.body.error);
  const l = sent.body.sheet.lines[0];
  assert.deepEqual([l.opening, l.imported, l.exported, l.closing], [13, null, 2, 11]);
  assert.equal(sent.body.sheet.error_count, 0);
});

test('quản lý sửa sổ đã gửi → báo chung (quản lý + nhân viên), ghi lịch sử, tồn đầu ngày sau đổi theo', async () => {
  const d1 = (await sheet('2026-12-01', manager)).sheet;
  const a = d1.lines[0];
  const r = await t.api('/stock/sheets/' + d1.code, { token: manager, method: 'PUT', body: { lines: [{ ...a, closing: 12 }] } });
  assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.changed, 2); // tồn cuối + xuất
  assert.equal(r.body.sheet.changes[0].is_manager, 1);
  const d2 = (await sheet('2026-12-02', manager)).sheet.lines[0];
  assert.deepEqual([d2.opening, d2.exported, d2.closing], [12, 1, 11]);
  for (const token of [manager, barista]) {
    const items = (await t.api('/notifications', { token })).body.items;
    assert.ok(items.some((x) => x.title.startsWith('Đã sửa Sổ tồn bar 01/12') && /tồn cuối 13 → 12/.test(x.body)), 'thông báo chung');
  }
  assert.ok(!(await t.api('/notifications', { token: cashier })).body.items.some((x) => x.title.startsWith('Đã sửa Sổ tồn bar')));
  // Quản lý sửa tồn đầu khác sổ hôm trước → báo sai lệch
  const r2 = await t.api('/stock/sheets/' + (await sheet('2026-12-02', manager)).sheet.code, { token: manager, method: 'PUT', body: { lines: [{ ...d2, opening: 14 }] } });
  assert.deepEqual(r2.body.sheet.issues.filter((i) => i.level === 'error').map((i) => i.text), ['Đường trắng: tồn đầu 14 nhưng tồn cuối hôm trước 12']);
});

test('sổ đã xác nhận: nhân viên không sửa được, quản lý vẫn sửa được; nhân viên xem được lịch sử', async () => {
  const code = (await sheet('2026-12-02', manager)).sheet.code;
  const ok = await t.api(`/stock/sheets/${code}/confirm`, { token: manager, method: 'POST', body: { note: 'Đếm lại, đúng' } });
  assert.equal(ok.body.sheet.status, 'confirmed');
  assert.equal((await t.api('/stock/sheets/' + code, { token: barista, method: 'PUT', body: { lines: [] } })).status, 400);
  assert.equal((await t.api('/stock/sheets/' + code, { token: manager, method: 'PUT', body: { lines: [] } })).status, 200);
  const h = await t.api('/stock/bar/history?from=2026-11-25', { token: barista });
  assert.equal(h.status, 200, h.body.error);
  assert.ok(h.body.sheets.some((x) => x.date === '2026-12-02'));
});

test('quản lý yêu cầu sửa → người nhập nhận thông báo và sửa được trong hạn', async () => {
  const d = await sheet('2026-12-01', manager);
  const r = await t.api(`/stock/sheets/${d.sheet.code}/confirm`, { token: manager, method: 'POST', body: { action: 'reopen', note: 'Sửa dòng đường nước', hours: 2 } });
  assert.equal(r.body.sheet.status, 'draft');
  const items = (await t.api('/notifications', { token: barista })).body.items;
  assert.ok(items.some((x) => x.title.startsWith('Cần sửa Sổ tồn bar 01/12') && /Sửa dòng đường nước/.test(x.body)));
  assert.equal((await t.api('/stock/sheets/' + d.sheet.code, { token: barista, method: 'PUT', body: { lines: [] } })).status, 200);
});

test('đến giờ nhập: chuông mời đúng vai trò (bar → pha chế, quầy → mọi nhân viên)', async () => {
  const { notificationTick } = await import('../notifications/events.js');
  const { currentSheetDate } = await import('./service.js');
  await t.api('/stock/bar/sheet', { token: barista });
  await t.api('/stock/quay/sheet', { token: cashier });
  const date = currentSheetDate();
  t.q.run('UPDATE stock_sheets SET opens_at = ?, closes_at = ? WHERE date = ?', new Date(Date.now() - 60000).toISOString(), new Date(Date.now() + 3600000).toISOString(), date);
  await notificationTick();
  const titles = async (token) => (await t.api('/notifications', { token })).body.items.map((x) => x.title);
  assert.ok((await titles(barista)).some((x) => x.startsWith('Mời nhập Sổ tồn bar')));
  assert.ok((await titles(server)).some((x) => x.startsWith('Mời nhập Sổ tồn quầy')));
  assert.ok((await titles(cashier)).some((x) => x.startsWith('Mời nhập Sổ tồn quầy')));
  assert.ok(!(await titles(server)).some((x) => x.includes('Sổ tồn bar')));
  assert.ok(!(await titles(manager)).some((x) => x.startsWith('Mời nhập')), 'quản lý không nhận lời mời của nhân viên');
});

test('quản lý thêm / sửa / tắt món trong sổ', async () => {
  const add = await t.api('/stock/bar/items', { token: manager, method: 'POST', body: { name: 'Trà sen', grp: 'Trà', brand: 'Mixtea' } });
  assert.equal(add.status, 200, add.body.error);
  const items = (await t.api('/stock/bar/items', { token: manager })).body.items;
  const tra = items.filter((i) => i.grp === 'Trà');
  assert.equal(tra.at(-1).name, 'Trà sen');
  assert.equal((await t.api('/stock/bar/items', { token: barista, method: 'POST', body: { name: 'x' } })).status, 403);
  await t.api('/stock/items/' + add.body.item.id, { token: manager, method: 'PUT', body: { name: 'Trà sen vàng' } });
  await t.api('/stock/items/' + add.body.item.id, { token: manager, method: 'DELETE' });
  assert.ok(!(await t.api('/stock/bar/items', { token: manager })).body.items.some((i) => i.name.startsWith('Trà sen')));
});

test('quản lý đổi tên nhóm gõ nhầm → mọi món trong nhóm đổi theo; nhân viên không đổi được', async () => {
  const r = await t.api('/stock/quay/groups', { token: manager, method: 'PUT', body: { from: 'Hỗn hợp', to: 'Vệ sinh' } });
  assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.changed, 8);
  const items = (await t.api('/stock/quay/items', { token: manager })).body.items;
  assert.equal(items.filter((i) => i.grp === 'Vệ sinh').length, 8);
  assert.ok(!items.some((i) => i.grp === 'Hỗn hợp'));
  assert.equal((await t.api('/stock/quay/groups', { token: cashier, method: 'PUT', body: { from: 'Túi', to: 'X' } })).status, 403);
  assert.equal((await t.api('/stock/quay/groups', { token: manager, method: 'PUT', body: { from: 'Không có', to: 'X' } })).status, 404);
  assert.equal((await t.api('/stock/quay/groups', { token: manager, method: 'PUT', body: { from: 'Túi', to: ' ' } })).status, 400);
});

test('quản lý xóa nhóm → mọi món trong nhóm biến khỏi sổ mới, sổ đã gửi giữ nguyên; nhân viên không xóa được', async () => {
  const before = (await t.api('/stock/quay/items', { token: manager })).body.items;
  const n = before.filter((i) => i.grp === 'Giấy').length;
  assert.ok(n > 0);
  assert.equal((await t.api('/stock/quay/groups', { token: cashier, method: 'DELETE', body: { name: 'Giấy' } })).status, 403);
  const r = await t.api('/stock/quay/groups', { token: manager, method: 'DELETE', body: { name: 'Giấy' } });
  assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.removed, n);
  assert.ok(!r.body.items.some((i) => i.grp === 'Giấy'));
  assert.equal(r.body.items.length, before.length - n);
  assert.equal((await t.api('/stock/quay/groups', { token: manager, method: 'DELETE', body: { name: 'Giấy' } })).status, 404);
  // Sổ đã gửi trước đó vẫn còn các món nhóm Giấy
  const sent = t.q.get("SELECT COUNT(*) n FROM stock_lines l JOIN stock_sheets s ON s.id = l.sheet_id WHERE s.book = 'quay' AND s.status != 'draft' AND l.grp = 'Giấy'").n;
  const hadSent = t.q.get("SELECT COUNT(*) n FROM stock_sheets WHERE book = 'quay' AND status != 'draft'").n;
  if (hadSent) assert.ok(sent > 0);
});

test('nâng danh mục bản 4: sổ bar đã có dữ liệu → tắt đồ ăn vặt, đồ chiên, nước - bia', async () => {
  const { migrateStockCatalog } = await import('./items.js');
  const branch = t.q.get('SELECT branch_id FROM stock_items LIMIT 1').branch_id;
  t.q.run("INSERT INTO stock_items (branch_id, book, grp, name, position) VALUES (?, 'bar', 'Đồ chiên', 'Mực vòng', 999)", branch);
  t.q.run("INSERT OR REPLACE INTO meta (key, value) VALUES ('stock_catalog', '3')");
  migrateStockCatalog();
  assert.equal(t.q.get("SELECT COUNT(*) n FROM stock_items WHERE book = 'bar' AND active = 1 AND grp = 'Đồ chiên'").n, 0);
  assert.equal(t.q.get("SELECT value FROM meta WHERE key = 'stock_catalog'").value, '4');
});

test('cuối ngày: báo quản lý các món còn ≤ 3', async () => {
  const { lowStockNotice } = await import('./workflow.js');
  const d = (await sheet('2026-12-05', manager)).sheet;
  const [a, b, c] = d.lines;
  await t.api(`/stock/sheets/${d.code}/submit`, {
    token: manager, method: 'POST',
    body: { lines: [{ item_id: a.item_id, opening: 4, closing: 0 }, { item_id: b.item_id, opening: 9, closing: 3 }, { item_id: c.item_id, opening: 9, closing: 5 }] },
  });
  const s = t.q.get('SELECT * FROM stock_sheets WHERE code = ?', d.code);
  const low = lowStockNotice(s);
  assert.deepEqual(low.map((l) => l.closing), [0, 3]);
  const n = (await t.api('/notifications', { token: manager })).body.items.find((x) => x.title.startsWith('Sắp hết'));
  assert.ok(n, 'quản lý có thông báo');
  assert.equal(n.body, `Còn ≤ 3: ${a.name} 0, ${b.name} 3`);
  assert.ok(!(await t.api('/notifications', { token: barista })).body.items.some((x) => x.title.startsWith('Sắp hết')), 'nhân viên không nhận');
  assert.equal(lowStockNotice(s), null, 'chỉ báo 1 lần');
});

test('cuối tháng: tổng hợp Excel bar + quầy, báo quản lý; quản trị bấm xóa dữ liệu tháng (giữ sổ cuối để làm tồn đầu)', async () => {
  const ExcelJS = (await import('exceljs')).default;
  const { exportMonth } = await import('./exports.js');
  // 3 ngày tháng 11 cho sổ quầy
  for (const date of ['2026-11-28', '2026-11-29', '2026-11-30']) {
    const s = await sheet(date, manager, 'quay');
    await t.api(`/stock/sheets/${s.sheet.code}/submit`, {
      token: manager, method: 'POST',
      body: { lines: s.sheet.lines.slice(0, 3).map((l, i) => ({ item_id: l.item_id, opening: 10, imported: i, closing: 8 })) },
    });
  }
  assert.equal((await t.api('/stock/exports', { token: barista, method: 'POST', body: { month: '2026-11' } })).status, 403);
  const r = await t.api('/stock/exports', { token: manager, method: 'POST', body: { month: '2026-11' } });
  assert.equal(r.status, 403, 'quản lý thường không tự tổng hợp');
  const e = await exportMonth(1, '2026-11');
  assert.equal(e.sheet_count, 3);
  assert.equal(e.removed_count, 0);
  assert.equal(t.q.all("SELECT 1 FROM stock_sheets WHERE substr(date, 1, 7) = '2026-11'").length, 3, 'không tự xóa');
  assert.equal((await t.api(`/stock/exports/${e.id}/data`, { token: manager, method: 'DELETE' })).status, 403);
  const admin = await t.login('0900000000');
  const del = await t.api(`/stock/exports/${e.id}/data`, { token: admin, method: 'DELETE' });
  assert.equal(del.body.removed, 2);
  const left = t.q.all("SELECT date FROM stock_sheets WHERE substr(date, 1, 7) = '2026-11'").map((x) => x.date);
  assert.deepEqual(left, ['2026-11-30']);
  // Tháng sau vẫn tự lấy tồn đầu
  const d = (await t.api('/stock/sheets/' + (await sheet('2026-12-01', manager, 'quay')).sheet.code, { token: manager })).body;
  assert.ok(d.sheet.prev_date);

  const list = (await t.api('/stock/exports', { token: manager })).body.exports;
  assert.equal(list[0].month, '2026-11');
  const file = await fetch(`${t.base}/stock/exports/${list[0].id}/file`, { headers: { Authorization: 'Bearer ' + manager } });
  assert.equal(file.status, 200);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(await file.arrayBuffer()));
  assert.deepEqual(wb.worksheets.map((w) => w.name), [
    'Sổ tồn bar - tổng', 'Sổ tồn bar - từng ngày', 'Sổ tồn bar - lịch sử sửa',
    'Sổ tồn quầy - tổng', 'Sổ tồn quầy - từng ngày', 'Sổ tồn quầy - lịch sử sửa',
  ]);
  const sum = wb.getWorksheet('Sổ tồn quầy - tổng');
  const row = sum.getRow(2);
  assert.deepEqual([1, 2, 4, 5, 6, 7].map((i) => row.getCell(i).value), ['Ly - nắp', 'Ly tím 700ml', 10, 0, 6, 8]);
  assert.equal(wb.getWorksheet('Sổ tồn quầy - từng ngày').rowCount, 1 + 3 * 27);
  assert.ok((await t.api('/notifications', { token: manager })).body.items.some((x) => x.title.startsWith('File Excel sổ tồn tháng 11/2026')));
  assert.equal((await t.api(`/stock/exports/${list[0].id}/file`, { token: barista })).status, 403);
});

test('quản trị xóa 1 sổ trong lịch sử; quản lý / nhân viên không xóa được', async () => {
  const code = (await sheet('2026-12-02', manager)).sheet.code;
  assert.equal((await t.api('/stock/sheets/' + code, { token: manager, method: 'DELETE' })).status, 403);
  assert.equal((await t.api('/stock/sheets/' + code, { token: barista, method: 'DELETE' })).status, 403);
  const admin = await t.login('0900000000');
  assert.equal((await t.api('/stock/sheets/' + code, { token: admin, method: 'DELETE' })).status, 200);
  assert.equal((await t.api('/stock/sheets/' + code, { token: admin })).status, 404);
  assert.ok(!(await t.api('/notifications', { token: manager })).body.items.some((x) => x.link?.includes(code)), 'thông báo của sổ đã xóa cũng mất');
});

test('nhân viên xin sửa sổ đã khóa → quản lý duyệt → đúng người đó sửa được trong hạn', async () => {
  const d = (await sheet('2026-12-05', manager)).sheet;
  await t.api(`/stock/sheets/${d.code}/confirm`, { token: manager, method: 'POST', body: { note: 'ok' } });
  const a = d.lines[0];
  const edit = (token) => t.api('/stock/sheets/' + d.code, { token, method: 'PUT', body: { lines: [{ ...a, closing: 1 }] } });
  assert.equal((await edit(barista)).status, 400, 'sổ đã xác nhận: chưa sửa được');
  const asked = await t.api(`/stock/sheets/${d.code}/edit-request`, { token: barista, method: 'POST', body: { reason: 'Đếm nhầm đường trắng' } });
  assert.equal(asked.status, 200, asked.body.error);
  assert.equal(asked.body.my_request.status, 'pending');
  assert.equal((await t.api(`/stock/sheets/${d.code}/edit-request`, { token: barista, method: 'POST', body: { reason: 'x' } })).status, 400, 'không gửi trùng');
  const n = (await t.api('/notifications', { token: manager })).body.items.find((x) => x.title.startsWith('Xin sửa Sổ tồn bar 05/12'));
  assert.ok(n?.needs_action);
  assert.match(n.body, /Đếm nhầm đường trắng/);

  const m = (await t.api('/stock/sheets/' + d.code, { token: manager })).body;
  assert.equal(m.requests.length, 1);
  assert.equal((await t.api('/stock/edit-requests/' + m.requests[0].id, { token: barista, method: 'POST', body: { action: 'approve' } })).status, 403);
  const ok = await t.api('/stock/edit-requests/' + m.requests[0].id, { token: manager, method: 'POST', body: { action: 'approve', hours: 2 } });
  assert.equal(ok.body.sheet.status, 'submitted', 'sổ quay về đã gửi để xác nhận lại');
  assert.ok((await t.api('/notifications', { token: barista })).body.items.some((x) => x.title.startsWith('Được sửa Sổ tồn bar 05/12')));
  assert.equal((await edit(barista)).status, 200, 'được duyệt thì sửa được');
  assert.equal((await t.api('/stock/sheets/' + d.code, { token: cashier })).status, 403);
  // Hết hạn thì khóa lại
  t.q.run("UPDATE stock_edit_requests SET until = '2000-01-01T00:00:00Z'");
  t.q.run("UPDATE stock_sheets SET status = 'confirmed' WHERE code = ?", d.code);
  assert.equal((await edit(barista)).status, 400);
});

test('chuông: bấm xóa chỉ ẩn khỏi chuông của mình, người khác vẫn thấy; xóa hết', async () => {
  const mine = (await t.api('/notifications', { token: barista })).body.items;
  assert.ok(mine.length >= 2);
  const r = await t.api('/notifications/clear', { token: barista, method: 'POST', body: { ids: [mine[0].id] } });
  assert.ok(!r.body.items.some((x) => x.id === mine[0].id));
  const shared = (await t.api('/notifications', { token: manager })).body.items;
  const all = await t.api('/notifications/clear', { token: manager, method: 'POST', body: {} });
  assert.equal(all.body.items.length, 0);
  assert.equal(all.body.unseen, 0);
  assert.ok(shared.length > 0);
  assert.ok((await t.api('/notifications', { token: barista })).body.items.length >= 1, 'quản lý xóa không ảnh hưởng nhân viên');
});
