// Quản lý: tạo khung theo ca, sổ đồ khô, quyền với nhân viên chi nhánh khác
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startTestServer, fakeJpeg } from '../../core/testing.js';

let t, admin, manager;
before(async () => {
  t = await startTestServer();
  [admin, manager] = await Promise.all(['0900000000', '0900000001'].map(t.login));
});
after(() => t.close());

test('tạo khung 4 ca lần 2 không tạo trùng', async () => {
  const r = await t.api('/slots/generate', { token: manager, method: 'POST', body: { role: 'cashier' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.created, 0);
  const n = t.q.get("SELECT COUNT(*) AS n FROM slots WHERE role = 'cashier' AND cash_close = 1").n;
  assert.equal(n, 4);
});

test('sổ đồ khô: thêm, đổi tên, xóa', async () => {
  const list = async () => (await t.api('/dry-items', { token: manager })).body.items;
  const before = (await list()).length;
  await t.api('/dry-items', { token: manager, method: 'POST', body: { name: 'Bánh quy' } });
  const added = (await list()).find((x) => x.name === 'Bánh quy');
  assert.ok(added);
  await t.api('/dry-items/' + added.id, { token: manager, method: 'PUT', body: { name: 'Bánh quy bơ' } });
  assert.ok((await list()).some((x) => x.name === 'Bánh quy bơ'));
  await t.api('/dry-items/' + added.id, { token: manager, method: 'DELETE' });
  assert.equal((await list()).length, before);
});

test('quản lý xem được nhân viên chi nhánh khác nhưng không sửa được', async () => {
  const b = await t.api('/branches', { token: admin, method: 'POST', body: { name: 'Chi nhánh 2' } });
  assert.equal(b.status, 200);
  const branchId = b.body.branch?.id ?? t.q.get("SELECT id FROM branches WHERE name = 'Chi nhánh 2'").id;
  const u = await t.api('/users', { token: admin, method: 'POST', body: { name: 'NV khác', phone: '0911111111', roles: ['server'], branch_id: branchId } });
  assert.equal(u.status, 200);
  const users = (await t.api('/users', { token: manager })).body.users;
  const other = users.find((x) => x.phone === '0911111111');
  assert.ok(other, 'quản lý thấy nhân viên chi nhánh khác');
  assert.equal(other.can_edit, false);
  // Chặn sửa: trả 404 như thể không có nhân viên này, và tên không đổi
  assert.equal((await t.api('/users/' + other.id, { token: manager, method: 'PUT', body: { name: 'Đổi' } })).status, 404);
  assert.equal(t.q.get('SELECT name FROM users WHERE id = ?', other.id).name, 'NV khác');
});

test('ảnh mẫu tải ở 1 khung → dùng chung cho cả 8 khung pha chế (đầu + cuối ca 4 ca)', async () => {
  const items = (title) =>
    t.q.all("SELECT i.* FROM slot_items i JOIN slots s ON s.id = i.slot_id WHERE s.role = 'barista' AND s.active = 1 AND i.title = ?", title);
  const one = items('Quầy bar')[0];
  const form = new FormData();
  form.append('sample', new Blob([await fakeJpeg()], { type: 'image/jpeg' }), 'm.jpg');
  form.append('criteria', 'Quầy sạch, không đồ thừa');
  assert.equal((await t.api('/items/' + one.id, { token: manager, method: 'PUT', form })).status, 200);
  const all = items('Quầy bar');
  assert.equal(all.length, 8);
  assert.equal(new Set(all.map((i) => i.sample_path)).size, 1);
  assert.ok(all[0].sample_path);
  assert.ok(all.every((i) => i.criteria === 'Quầy sạch, không đồ thừa'));
  // Vai trò khác không bị ảnh hưởng
  assert.equal(t.q.get("SELECT COUNT(*) n FROM slot_items i JOIN slots s ON s.id = i.slot_id WHERE s.role != 'barista' AND i.sample_path IS NOT NULL").n, 0);
  const file = path.join(t.dir, 'uploads', all[0].sample_path);
  assert.ok(fs.existsSync(file));

  // Thêm hạng mục ở 1 khung → cả 8 khung có; xóa → mất cả 8 và xóa file ảnh mẫu
  const slotId = one.slot_id;
  assert.equal((await t.api(`/slots/${slotId}/items`, { token: manager, method: 'POST', body: { title: 'Máy pha' } })).status, 200);
  assert.equal(items('Máy pha').length, 8);
  await t.api('/items/' + items('Máy pha')[3].id, { token: manager, method: 'DELETE' });
  assert.equal(items('Máy pha').length, 0);
  await t.api('/items/' + all[5].id, { token: manager, method: 'DELETE' });
  assert.equal(items('Quầy bar').length, 0);
  assert.ok(!fs.existsSync(file), 'file ảnh mẫu bị xóa khi không còn khung nào dùng');
});

test('khung cũ mở trước 15 phút (5h45) được chuyển sang mở đúng giờ vào ca', async () => {
  const { migrateShiftSlots } = await import('./shifts.js');
  const b = t.q.get('SELECT id FROM branches LIMIT 1').id;
  t.q.run("INSERT INTO slots (branch_id, name, role, start_time, deadline_min, late_min) VALUES (?, 'Phục vụ đầu ca 06h-12h', 'server', '05:45', 15, 30)", b);
  t.q.run("INSERT INTO slots (branch_id, name, role, start_time, deadline_min, late_min) VALUES (?, 'Phục vụ cuối ca 18h-24h', 'server', '23:45', 15, 30)", b);
  t.q.run("INSERT INTO slots (branch_id, name, role, start_time, deadline_min, late_min) VALUES (?, 'Kiểm kho', 'server', '05:45', 15, 30)", b);
  migrateShiftSlots();
  const get = (n) => t.q.get('SELECT start_time, item_group FROM slots WHERE name = ? AND item_group IS ? ORDER BY id DESC', n, n === 'Kiểm kho' ? null : 'server');
  assert.deepEqual({ ...get('Phục vụ đầu ca 06h-12h') }, { start_time: '06:00', item_group: 'server' });
  assert.deepEqual({ ...get('Phục vụ cuối ca 18h-24h') }, { start_time: '23:45', item_group: 'server' });
  assert.equal(get('Kiểm kho').start_time, '05:45');
});
