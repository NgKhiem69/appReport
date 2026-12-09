// Quản lý: tạo khung theo ca, sổ đồ khô, quyền với nhân viên chi nhánh khác
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../../core/testing.js';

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
