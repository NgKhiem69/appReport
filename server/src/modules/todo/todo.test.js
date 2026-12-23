// Số việc đang chờ trên menu: đúng loại, đúng chi nhánh, chỉ quản lý và quản trị xem được
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../../core/testing.js';

let t, admin, manager;
before(async () => {
  t = await startTestServer();
  admin = await t.login('0900000000');
  manager = await t.login('0900000001');
});
after(() => t.close());

const todo = async (token = admin, branch = '') => (await t.api('/todo?branch_id=' + branch, { token })).body;

test('nhân viên không xem được, quản lý chỉ thấy chi nhánh của mình', async () => {
  assert.equal((await t.api('/todo', { token: await t.login('0900000002') })).status, 403);
  const s = t.q.get('SELECT * FROM sessions LIMIT 1');
  const user = t.q.get("SELECT id FROM users WHERE phone = '0900000002'").id;
  t.q.run("INSERT INTO submissions (session_id, user_id, status, submitted_at) VALUES (?, ?, 'pending', ?)", s.id, user, new Date().toISOString());
  assert.equal((await todo()).review, 1);
  assert.equal((await todo(admin, 9999)).review, 0);
  assert.equal((await todo(manager, 9999)).review, 1, 'quản lý không đổi được chi nhánh');
  const queue = async (id) => (await t.api('/reviews?branch_id=' + id, { token: admin })).body.submissions.length;
  assert.equal(await queue(s.branch_id), 1);
  assert.equal(await queue(9999), 0);
});
