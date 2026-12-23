// Số việc đang chờ trên menu: đúng loại, đúng chi nhánh, chỉ quản lý và quản trị xem được
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../../core/testing.js';
import { vnDateStr } from '../../core/time.js';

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

test('sổ tồn: có chỗ sai thì đếm, xác nhận xong thì hết', async () => {
  const b = t.q.get('SELECT id FROM branches LIMIT 1').id;
  const now = new Date().toISOString();
  const day = vnDateStr(new Date(Date.now() - 5 * 86400000));
  const before = (await todo()).bar;
  const add = (code, date) =>
    t.q.run(
      `INSERT INTO stock_sheets (branch_id, book, date, code, opens_at, deadline_at, closes_at, status, submitted_at, issues_json)
       VALUES (?, 'bar', ?, ?, ?, ?, ?, 'submitted', ?, ?)`,
      b, date, code, now, now, now, now, JSON.stringify([{ level: 'error', text: 'x' }]),
    );
  add('tdmoi', day);
  add('tdcu', '2020-01-01'); // quá 30 ngày: không đếm
  assert.equal((await todo()).bar, before + 1);
  const history = async (id) => (await t.api('/stock/bar/history?branch_id=' + id, { token: admin })).body.sheets;
  assert.ok((await history(b)).some((x) => x.code === 'tdmoi'), 'lịch sử sổ lọc theo chi nhánh');
  assert.equal((await history(9999)).length, 0);
  t.q.run("UPDATE stock_sheets SET status = 'confirmed' WHERE code = 'tdmoi'");
  assert.equal((await todo()).bar, before);
});
