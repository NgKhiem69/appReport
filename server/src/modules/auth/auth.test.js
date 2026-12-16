// Đăng nhập bằng SĐT + 4 số cuối
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../../core/testing.js';

let t;
before(async () => (t = await startTestServer()));
after(() => t.close());

test('mật khẩu mặc định là 4 số cuối SĐT', async () => {
  const ok = await t.api('/auth/login', { method: 'POST', body: { phone: '0900000002', pin: '0002' } });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.token);
  const bad = await t.api('/auth/login', { method: 'POST', body: { phone: '0900000002', pin: '1234' } });
  assert.equal(bad.status, 400);
});

test('/me trả đúng người dùng, thiếu token thì 401', async () => {
  const token = await t.login('0900000004');
  const me = await t.api('/auth/me', { token });
  assert.equal(me.body.user.phone, '0900000004');
  assert.equal((await t.api('/auth/me')).status, 401);
});

test('nhân viên tự sửa họ tên, gmail, ngày sinh, địa chỉ – không tự đổi SĐT/vai trò', async () => {
  const token = await t.login('0900000003');
  const r = await t.api('/auth/me', {
    token, method: 'PUT',
    body: { name: '  Lê   Minh Phục ', email: 'Phuc.Le@Gmail.com', birthday: '2001-05-20', address: '12 Lê Lợi, Q1', phone: '0999999999', roles: ['admin'] },
  });
  assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.user.name, 'Lê Minh Phục');
  assert.equal(r.body.user.email, 'phuc.le@gmail.com');
  assert.equal(r.body.user.birthday, '2001-05-20');
  assert.equal(r.body.user.address, '12 Lê Lợi, Q1');
  assert.equal(r.body.user.phone, '0900000003');
  assert.deepEqual(r.body.user.roles, ['server']);
  for (const body of [{ email: 'khong-phai-mail' }, { birthday: '2001-02-30' }, { name: '' }]) {
    assert.equal((await t.api('/auth/me', { token, method: 'PUT', body })).status, 400, JSON.stringify(body));
  }
  // Gửi thiếu trường → giữ nguyên; xóa gmail bằng chuỗi rỗng
  const r2 = await t.api('/auth/me', { token, method: 'PUT', body: { email: '' } });
  assert.equal(r2.body.user.email, null);
  assert.equal(r2.body.user.birthday, '2001-05-20');
});

test('một nhân viên giữ nhiều vai trò: thấy báo cáo của cả hai vai trò', async () => {
  const manager = await t.login('0900000001');
  const u = t.q.get("SELECT id FROM users WHERE phone = '0900000002'");
  const put = await t.api('/users/' + u.id, { token: manager, method: 'PUT', body: { roles: ['barista', 'cashier', 'admin'] } });
  assert.equal(put.status, 200, put.body.error);
  assert.deepEqual(put.body.user.roles, ['barista', 'cashier']); // quản lý không cấp được quyền quản trị
  const token = await t.login('0900000002');
  const me = (await t.api('/auth/me', { token })).body.user;
  assert.deepEqual(me.roles, ['barista', 'cashier']);
  const roles = new Set((await t.api('/sessions', { token })).body.sessions.map((s) => s.role));
  assert.ok(roles.has('barista') && roles.has('cashier'), [...roles].join(','));
});
