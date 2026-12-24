// Sổ bánh, Sổ tủ lạnh: ghi theo ca, chốt sổ, tồn hôm qua, 2 người cùng ghi, quyền sửa
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, fakeJpeg } from '../../core/testing.js';
import { vnDateStr } from '../../core/time.js';

let t, admin, manager, staff, other, branch;
const today = vnDateStr();
const yesterday = new Date(new Date(today).getTime() - 86400000).toISOString().slice(0, 10);

before(async () => {
  t = await startTestServer();
  [admin, manager, staff, other] = await Promise.all(['0900000000', '0900000001', '0900000002', '0900000003'].map(t.login));
  branch = t.q.get('SELECT id FROM branches').id;
});
after(() => t.close());

const ok = async (token, method, path, body) => {
  const r = await t.api('/daily' + path, { token, method, body });
  assert.equal(r.status, 200, r.body?.error);
  return r.body;
};
const refused = async (token, method, path, body, match) => {
  const r = await t.api('/daily' + path, { token, method, body });
  assert.equal(r.status, 400, JSON.stringify(r.body));
  assert.match(r.body.error, match);
};
const cake = async (name, date = today) => (await ok(staff, 'GET', '/cakes?date=' + date)).items.find((i) => i.name === name);
const row = (item, step, qty, was = null) => ({ item_id: item.id, step, qty, was });
async function add(book, name, more = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries({ book, name, ...more })) form.append(k, v);
  if (more.withPhoto) form.append('photo', new Blob([await fakeJpeg()], { type: 'image/jpeg' }), 'a.jpg');
  const r = await t.api('/daily/items', { token: manager, method: 'POST', form });
  assert.equal(r.status, 200, r.body?.error);
}

test('chỉ quản lý thêm, sửa, ẩn loại bánh; có ảnh kèm', async () => {
  await add('cake', 'Croissant', { price: 28000, withPhoto: 1 });
  await add('cake', 'Tart trứng', { price: 25000 });
  const c = await cake('Croissant');
  assert.equal(c.price, 28000);
  assert.equal((await fetch(t.base.replace('/api', '') + c.photo)).status, 200);
  assert.equal((await t.api('/daily/items', { token: staff })).status, 403);
  assert.equal((await t.api(`/daily/items/${c.id}/active`, { token: staff, method: 'PUT', body: { active: false } })).status, 403);
  await refused(manager, 'POST', '/items', { book: 'cake', name: 'croissant' }, /Đã có tên này/);
});

test('một ngày bán bánh: sáng lấy ra, tối lấy thêm, cuối ca ghi còn lại rồi chốt', async () => {
  let c = await cake('Croissant');
  await ok(staff, 'PUT', '/cakes', { date: today, rows: [row(c, 'am', 10)] });
  // Người khác mở trang từ trước nên chưa thấy số 10: không được đè lên
  await refused(other, 'PUT', '/cakes', { date: today, rows: [row(c, 'am', 4)] }, /Trần Thanh Tân vừa ghi Croissant: 10/);
  await ok(other, 'PUT', '/cakes', { date: today, rows: [row(c, 'pm', 2)] });
  c = await cake('Croissant');
  assert.deepEqual([c.am.qty, c.am.name, c.pm.qty, c.pm.name], [10, 'Trần Thanh Tân', 2, 'Lê Minh Phục']);
  await refused(other, 'POST', '/cakes/close', { date: today, rows: [] }, /Chưa ghi số còn lại: Croissant/);
  await refused(other, 'POST', '/cakes/close', { date: today, rows: [row(c, 'left', 13)] }, /chỉ lấy ra 12/);
  await refused(other, 'POST', '/cakes/close', { date: today, rows: [row(c, 'left', 1.5)] }, /số nguyên/);
  await ok(other, 'POST', '/cakes/close', { date: today, rows: [row(c, 'left', 3)] });
  assert.equal((await ok(staff, 'GET', '/cakes')).closed.name, 'Lê Minh Phục');
  // Chốt rồi: nhân viên không sửa được, quản lý sửa được và có ghi lại
  await refused(staff, 'PUT', '/cakes', { date: today, rows: [row(c, 'am', 11, 10)] }, /đã chốt/);
  await ok(manager, 'PUT', '/cakes', { date: today, rows: [row(c, 'left', 4, 3)] });
  assert.match(t.q.get('SELECT detail FROM book_log ORDER BY id DESC').detail, /Croissant còn lại 4/);
  assert.equal((await t.api('/daily/cakes/close?date=' + today, { token: staff, method: 'DELETE' })).status, 403);
  await ok(manager, 'DELETE', '/cakes/close?date=' + today);
  await ok(staff, 'PUT', '/cakes', { date: today, rows: [row(c, 'am', 11, 10)] });
});

test('còn lại của hôm qua hiện thành tồn hôm qua; nhân viên không ghi được ngày cũ', async () => {
  const c = await cake('Tart trứng');
  assert.equal(c.before, null);
  await refused(staff, 'PUT', '/cakes', { date: yesterday, rows: [row(c, 'am', 5)] }, /ngày mới/);
  await ok(manager, 'PUT', '/cakes', { date: yesterday, rows: [row(c, 'am', 5), row(c, 'left', 2)] });
  assert.equal((await cake('Tart trứng')).before, 2);
});

test('ẩn bánh: hôm nay không hiện nữa, ngày đã có số vẫn còn', async () => {
  const c = await cake('Tart trứng');
  await ok(manager, 'PUT', `/items/${c.id}/active`, { active: false });
  assert.equal(await cake('Tart trứng'), undefined);
  assert.equal((await cake('Tart trứng', yesterday)).left.qty, 2);
  await refused(staff, 'PUT', '/cakes', { date: today, rows: [row(c, 'am', 1)] }, /Danh sách vừa thay đổi/);
});

test('tủ lạnh: ghi số lẻ, nhớ lần đếm trước, mỗi chi nhánh một danh sách', async () => {
  await add('fridge', 'Sữa tươi', { unit: 'hộp' });
  const get = async (token = staff, more = '') => (await ok(token, 'GET', '/fridge?' + more)).items;
  const [milk] = await get();
  await ok(manager, 'PUT', '/fridge', { date: yesterday, rows: [row(milk, 'count', 6)] });
  await ok(staff, 'PUT', '/fridge', { date: today, rows: [row(milk, 'count', 3.5)] });
  const [now] = await get();
  assert.deepEqual([now.count.qty, now.count.name, now.last], [3.5, 'Trần Thanh Tân', { qty: 6, date: yesterday }]);
  await refused(staff, 'PUT', '/fridge', { date: today, rows: [row(milk, 'am', 1, 3.5)] }, /không hợp lệ/);
  t.q.run("INSERT INTO branches (id, name) VALUES (99, 'Khác')");
  assert.deepEqual(await get(admin, 'branch_id=99'), []);
  assert.equal((await get(staff, 'branch_id=99')).length, 1); // nhân viên luôn ở chi nhánh của mình
});

test('thêm sẵn menu bánh: chạy lại không trùng; xóa chi nhánh thì sạch', async () => {
  const { addMenuCakes } = await import('./menu.js');
  const { deleteBranch } = await import('../manage/branch-delete.js');
  const photo = () => fakeJpeg();
  const first = await addMenuCakes(99, () => Promise.reject(new Error('mất mạng'))); // không tải được ảnh thì vẫn thêm bánh
  assert.deepEqual([first.added.length, first.noPhoto.length], [12, 12]);
  assert.deepEqual(await addMenuCakes(99, photo), { added: [], photos: 12, noPhoto: [] });
  assert.equal((await addMenuCakes(99, photo)).photos, 0);
  assert.equal((await ok(admin, 'GET', '/cakes?branch_id=99')).items.length, 12);
  deleteBranch(99);
  assert.equal(t.q.get('SELECT COUNT(*) AS n FROM daily_items WHERE branch_id = 99').n, 0);
  deleteBranch(branch); // chi nhánh có số đã ghi và người ghi
  assert.equal(t.q.get('SELECT COUNT(*) AS n FROM daily_counts').n, 0);
});
