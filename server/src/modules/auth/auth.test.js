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
