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

test('thêm khung chọn đầu + giữa + cuối ca → tự tạo đủ khung của 4 ca, mỗi khung nhận 15 phút', async () => {
  const r = await t.api('/slot-groups', { token: manager, method: 'POST', body: { name: 'Kiểm kho bar', role: 'barista', moments: ['dau', 'giua', 'cuoi'] } });
  assert.equal(r.status, 200, r.body.error);
  assert.deepEqual(
    r.body.group.slots.map((s) => `${s.start_time} ${s.name}`),
    [
      '00:00 Kiểm kho bar đầu ca 00h00-06h00',
      '03:00 Kiểm kho bar giữa ca 00h00-06h00',
      '05:45 Kiểm kho bar cuối ca 00h00-06h00',
      '06:00 Kiểm kho bar đầu ca 06h00-12h00',
      '09:00 Kiểm kho bar giữa ca 06h00-12h00',
      '11:45 Kiểm kho bar cuối ca 06h00-12h00',
      '12:00 Kiểm kho bar đầu ca 12h00-18h00',
      '15:00 Kiểm kho bar giữa ca 12h00-18h00',
      '17:45 Kiểm kho bar cuối ca 12h00-18h00',
      '18:00 Kiểm kho bar đầu ca 18h00-24h00',
      '21:00 Kiểm kho bar giữa ca 18h00-24h00',
      '23:45 Kiểm kho bar cuối ca 18h00-24h00',
    ],
  );
  assert.ok(r.body.group.slots.every((s) => s.deadline_min === 15 && s.late_min === 0));
  assert.equal((await t.api('/slot-groups', { token: manager, method: 'POST', body: { name: 'Kiểm kho bar', role: 'barista', moments: ['dau'] } })).status, 400);
  assert.equal((await t.api('/slot-groups', { token: manager, method: 'POST', body: { name: 'Không mốc', role: 'barista', moments: [] } })).status, 400);

  // Thêm hạng mục 1 lần → có ở cả 12 khung; bỏ "giữa ca" → còn 8 khung, đổi tên
  const key = r.body.group.key;
  await t.api(`/slots/${r.body.group.item_slot_id}/items`, { token: manager, method: 'POST', body: { title: 'Kệ ly' } });
  const up = await t.api('/slot-groups/' + key, { token: manager, method: 'PUT', body: { name: 'Kiểm kho', moments: ['dau', 'cuoi'] } });
  assert.equal(up.status, 200, up.body.error);
  assert.equal(up.body.group.slots.length, 8);
  assert.deepEqual(up.body.group.moments, ['dau', 'cuoi']);
  assert.equal(up.body.group.slots[1].name, 'Kiểm kho cuối ca 00h00-06h00');
  // Bật lại giữa ca → 4 khung mới có sẵn hạng mục
  const up2 = await t.api('/slot-groups/' + key, { token: manager, method: 'PUT', body: { moments: ['dau', 'giua', 'cuoi'] } });
  assert.equal(up2.body.group.slots.length, 12);
  const giua = up2.body.group.slots.filter((s) => s.moment === 'giua');
  for (const s of giua) assert.deepEqual(t.q.all('SELECT title FROM slot_items WHERE slot_id = ?', s.id).map((x) => x.title), ['Kệ ly']);

  assert.equal((await t.api('/slot-groups/' + key, { token: manager, method: 'DELETE' })).status, 200);
  const groups = (await t.api('/slot-groups', { token: manager })).body.groups.map((g) => g.name);
  assert.deepEqual(groups, ['Pha chế', 'Phục vụ', 'Thu ngân']);
});

test('khung nhóm cũ (mở trước 15 phút, trễ 15 phút) được chuyển sang giờ mới', async () => {
  const { migrateGroupSlots } = await import('./shifts.js');
  const id = Number(t.q.run(
    `INSERT INTO slots (branch_id, name, role, start_time, deadline_min, late_min, weekdays, item_group, group_name, cash_close)
     VALUES (1, 'Cũ đầu ca 18h00-24h00', 'server', '17:45', 15, 15, '135', 'gold', 'Cũ', 1)`,
  ).lastInsertRowid);
  assert.ok(migrateGroupSlots().includes(id));
  const s = t.q.get('SELECT * FROM slots WHERE id = ?', id);
  assert.deepEqual([s.start_time, s.deadline_min, s.late_min, s.weekdays, s.moment, s.shift_no, s.cash_close], ['18:00', 15, 0, '0123456', 'dau', 3, 0]);
  t.q.run('UPDATE slots SET active = 0 WHERE id = ?', id);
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

test('quản lý không xem, không sửa được nhân viên chi nhánh khác', async () => {
  const b = await t.api('/branches', { token: admin, method: 'POST', body: { name: 'Chi nhánh 2' } });
  assert.equal(b.status, 200);
  const branchId = b.body.branch?.id ?? t.q.get("SELECT id FROM branches WHERE name = 'Chi nhánh 2'").id;
  const u = await t.api('/users', { token: admin, method: 'POST', body: { name: 'NV khác', phone: '0911111111', roles: ['server'], branch_id: branchId } });
  assert.equal(u.status, 200);
  const users = (await t.api('/users', { token: manager })).body.users;
  const mine = t.q.get("SELECT branch_id FROM users WHERE phone = '0900000001'").branch_id;
  assert.ok(users.length > 0 && users.every((x) => x.branch_id === mine), 'chỉ thấy nhân viên chi nhánh mình');
  assert.ok(!users.some((x) => x.roles.includes('admin')), 'không thấy tài khoản quản trị');
  // Chi nhánh: quản lý chỉ thấy chi nhánh mình, quản trị thấy cả 2
  assert.deepEqual((await t.api('/branches', { token: manager })).body.branches.map((x) => x.id), [mine]);
  assert.ok((await t.api('/branches', { token: admin })).body.branches.length >= 2);
  assert.ok((await t.api('/users', { token: admin })).body.users.some((x) => x.phone === '0911111111'));
  const other = { id: u.body.user.id };
  // Chặn sửa: trả 404 như thể không có nhân viên này, và tên không đổi
  assert.equal((await t.api('/users/' + other.id, { token: manager, method: 'PUT', body: { name: 'Đổi' } })).status, 404);
  assert.equal(t.q.get('SELECT name FROM users WHERE id = ?', other.id).name, 'NV khác');
});

test('ảnh mẫu tải ở 1 khung → dùng chung cho cả 8 khung pha chế (đầu + cuối ca 4 ca)', async () => {
  const items = (title) =>
    t.q.all("SELECT i.* FROM slot_items i JOIN slots s ON s.id = i.slot_id WHERE s.group_name = 'Pha chế' AND s.active = 1 AND i.title = ?", title);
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

test('nhân viên: Gmail + ảnh đại diện (quản lý đổi cho nhân viên, ai cũng đổi ảnh của mình)', async () => {
  const branch = t.q.get("SELECT branch_id FROM users WHERE phone = '0900000001'").branch_id;
  const bad = await t.api('/users', { token: manager, method: 'POST', body: { name: 'Gmail Sai', phone: '0911222333', roles: ['barista'], email: 'abc' } });
  assert.match(bad.body.error, /Gmail không hợp lệ/);
  const add = await t.api('/users', { token: manager, method: 'POST', body: { name: 'Có Gmail', phone: '0911222333', roles: ['barista'], email: ' Co.Gmail@Gmail.com ' } });
  assert.equal(add.status, 200, add.body.error);
  assert.equal(add.body.user.email, 'co.gmail@gmail.com');
  assert.equal(add.body.user.branch_id, branch);
  const id = add.body.user.id;
  const up = await t.api('/users/' + id, { token: manager, method: 'PUT', body: { email: '' } });
  assert.equal(up.body.user.email, null);

  const photo = async () => {
    const form = new FormData();
    form.append('photo', new Blob([await fakeJpeg()], { type: 'image/jpeg' }), 'a.jpg');
    return form;
  };
  const a = await t.api(`/users/${id}/avatar`, { token: manager, method: 'POST', form: await photo() });
  assert.equal(a.status, 200, a.body.error);
  assert.match(a.body.user.avatar, /^\/uploads\/avatars\/\d+-[0-9a-f]+\.jpg$/);
  const file = path.join(t.dir, 'uploads', a.body.user.avatar.slice('/uploads/'.length));
  assert.ok(fs.existsSync(file));
  const listed = (await t.api('/users', { token: manager })).body.users.find((u) => u.id === id);
  assert.equal(listed.avatar, a.body.user.avatar);

  // Nhân viên tự đổi ảnh của mình được, ảnh người khác thì không
  const me = await t.login('0911222333');
  const mine = await t.api(`/users/${id}/avatar`, { token: me, method: 'POST', form: await photo() });
  assert.equal(mine.status, 200);
  assert.ok(!fs.existsSync(file), 'ảnh cũ đã xóa');
  const managerId = t.q.get("SELECT id FROM users WHERE phone = '0900000001'").id;
  assert.equal((await t.api(`/users/${managerId}/avatar`, { token: me, method: 'POST', form: await photo() })).status, 404);
  assert.ok((await t.api('/auth/me', { token: me })).body.user.avatar);
  // Quản lý không đổi ảnh quản trị
  const adminId = t.q.get("SELECT id FROM users WHERE phone = '0900000000'").id;
  assert.equal((await t.api(`/users/${adminId}/avatar`, { token: manager, method: 'POST', form: await photo() })).status, 404);
  const del = await t.api(`/users/${id}/avatar`, { token: me, method: 'DELETE' });
  assert.equal(del.body.user.avatar, null);
});

test('quản trị thêm / sửa / xóa chi nhánh (phạm vi); quản lý không được', async () => {
  const add = await t.api('/branches', { token: admin, method: 'POST', body: { name: '  Chi   nhánh  Thử ' } });
  assert.equal(add.status, 200, add.body.error);
  const id = add.body.branch.id;
  assert.equal(add.body.branch.name, 'Chi nhánh Thử');
  assert.equal((await t.api('/branches', { token: admin, method: 'POST', body: { name: 'chi nhánh thử' } })).status, 400, 'trùng tên');
  assert.equal((await t.api('/branches/' + id, { token: manager, method: 'PUT', body: { name: 'X' } })).status, 403);
  assert.equal((await t.api('/branches/' + id, { token: manager, method: 'DELETE' })).status, 403);

  const put = await t.api('/branches/' + id, { token: admin, method: 'PUT', body: { name: 'Chi nhánh Quận 3', address: '5 Võ Văn Tần' } });
  assert.equal(put.status, 200, put.body.error);
  assert.equal(put.body.branch.name, 'Chi nhánh Quận 3');
  assert.equal(put.body.branch.address, '5 Võ Văn Tần');

  // Có khung, dữ liệu tự sinh và 1 nhân viên → phải chọn nơi chuyển nhân viên
  await t.api('/slot-groups', { token: admin, method: 'POST', body: { name: 'Vệ sinh', role: 'server', moments: ['dau'], branch_id: id } });
  await t.api('/dry-items?branch_id=' + id, { token: admin });
  const u = await t.api('/users', { token: admin, method: 'POST', body: { name: 'NV Q3', phone: '0911555666', roles: ['server'], branch_id: id } });
  assert.equal(u.status, 200, u.body.error);
  const noMove = await t.api('/branches/' + id, { token: admin, method: 'DELETE' });
  assert.equal(noMove.status, 400);
  assert.match(noMove.body.error, /Còn 1 nhân viên/);
  const main = t.q.get('SELECT id FROM branches WHERE id != ? ORDER BY id LIMIT 1', id).id;
  const del = await t.api('/branches/' + id, { token: admin, method: 'DELETE', body: { move_to: main } });
  assert.equal(del.status, 200, del.body.error);
  assert.equal(t.q.get('SELECT 1 AS x FROM branches WHERE id = ?', id), undefined);
  assert.equal(t.q.get("SELECT branch_id FROM users WHERE phone = '0911555666'").branch_id, main);
  assert.equal(t.q.get('SELECT COUNT(*) AS n FROM slots WHERE branch_id = ?', id).n, 0);
});

test('xóa hẳn chi nhánh đã có báo cáo: phải gõ đúng tên, chi nhánh khác không bị đụng', async () => {
  const add = await t.api('/branches', { token: admin, method: 'POST', body: { name: 'Chi nhánh Demo' } });
  const id = add.body.branch.id;
  const user = (name, phone, roles) => t.api('/users', { token: admin, method: 'POST', body: { name, phone, roles, branch_id: id } });
  const nv = (await user('NV Demo', '0911000111', ['server'])).body.user.id;
  const ad = (await user('Admin Demo', '0911000222', ['admin'])).body.user.id;
  await t.api('/slot-groups', { token: admin, method: 'POST', body: { name: 'Vệ sinh', role: 'server', moments: ['dau'], branch_id: id } });
  const s = t.q.get('SELECT id FROM sessions WHERE branch_id = ? LIMIT 1', id);
  t.q.run("INSERT INTO submissions (session_id, user_id, status) VALUES (?, ?, 'pending')", s.id, nv);
  // Nhân viên demo cũng từng nộp ở chi nhánh chính: báo cáo đó phải còn, chỉ mất tên
  await t.api('/sessions', { token: manager });
  const other = t.q.get('SELECT id FROM sessions WHERE branch_id != ? AND id NOT IN (SELECT session_id FROM submissions) LIMIT 1', id);
  t.q.run("INSERT INTO submissions (session_id, user_id, status) VALUES (?, ?, 'approved')", other.id, nv);

  const { body } = await t.api(`/branches/${id}/contents`, { token: admin });
  assert.deepEqual([body.staff, body.admins, body.reports], [1, 1, 1]);
  assert.equal((await t.api(`/branches/${id}/contents`, { token: manager })).status, 403);
  const del = (b) => t.api('/branches/' + id, { token: admin, method: 'DELETE', body: b });
  assert.match((await del({ staff: 'delete' })).body.error, /Gõ đúng tên/);
  assert.match((await del({ staff: 'delete', confirm: 'demo' })).body.error, /Gõ đúng tên/);
  const old = await t.login('0911000111');
  const before = t.q.get('SELECT COUNT(*) AS n FROM users').n;
  const ok = await del({ staff: 'delete', confirm: 'Chi nhánh Demo' });
  assert.equal(ok.status, 200, ok.body.error);
  assert.equal(t.q.get('SELECT COUNT(*) AS n FROM users').n, before - 1);
  assert.equal(t.q.get('SELECT branch_id FROM users WHERE id = ?', ad).branch_id, null, 'giữ tài khoản quản trị');
  assert.equal(t.q.get('SELECT user_id FROM submissions WHERE session_id = ?', other.id).user_id, null);
  for (const table of ['sessions', 'slots', 'cash_shifts', 'stock_items', 'notifications']) {
    assert.equal(t.q.get(`SELECT COUNT(*) AS n FROM ${table} WHERE branch_id = ?`, id).n, 0, table);
  }
  // Phiên đăng nhập cũ không vào được tài khoản mới trùng số id
  assert.equal((await t.api('/auth/me', { token: old })).status, 401);
  t.q.run("INSERT INTO users (id, name, phone, pin_hash, roles, created_at) VALUES (?, 'Mới', '0911000333', 'x', 'admin', datetime('now', '+5 seconds'))", nv);
  assert.equal((await t.api('/auth/me', { token: old })).status, 401);
  t.q.run('DELETE FROM users WHERE id = ?', nv);
});

test('chỉnh ca của chi nhánh: khung ảnh và ca chốt đổi theo, báo cáo đã gửi giữ nguyên', async () => {
  const { vnDateStr } = await import('../../core/time.js');
  const { ensureCashShifts } = await import('../cash/shifts.js');
  const today = vnDateStr();
  const b = (await t.api('/branches', { token: admin, method: 'POST', body: { name: 'Chi nhánh Ca' } })).body.branch.id;
  const group = async () => (await t.api('/slot-groups?branch_id=' + b, { token: admin })).body;
  await t.api('/slot-groups', { token: admin, method: 'POST', body: { name: 'Pha chế', role: 'barista', moments: ['dau', 'cuoi'], branch_id: b } });
  ensureCashShifts('2026-01-05');
  ensureCashShifts(today);
  const names = () => t.q.all('SELECT slot_name, opens_at FROM sessions WHERE branch_id = ? AND date = ? ORDER BY opens_at, id', b, today).map((x) => x.slot_name);
  const cash = (d) => t.q.all('SELECT slot_name FROM cash_shifts WHERE branch_id = ? AND date = ? ORDER BY opens_at', b, d).map((x) => x.slot_name);
  assert.equal(names().length, 8);
  assert.equal(cash(today).length, 4);
  const sent = t.q.get("SELECT id FROM sessions WHERE branch_id = ? AND slot_name = 'Pha chế đầu ca 06h00-12h00'", b).id;
  t.q.run("INSERT INTO submissions (session_id, status) VALUES (?, 'approved')", sent);

  const old = (await group()).shifts;
  assert.equal(old.length, 4);
  const shift = (no, start, end, dau, cuoi) => ({ no, start, end, dau, giua: ['10:00', '10:15'], cuoi });
  const put = (shifts, token = admin) => t.api(`/branches/${b}/shifts`, { token, method: 'PUT', body: { shifts } });
  const three = [
    shift(1, '07:00', '15:00', ['06:50', '07:20'], ['14:40', '15:00']),
    shift(2, '15:00', '22:30', ['15:00', '15:15'], ['22:15', '22:30']),
    shift(undefined, '22:30', '06:00', ['22:30', '22:45'], ['05:45', '06:00']),
  ];
  assert.equal((await put(three, manager)).status, 404, 'quản lý chi nhánh khác không sửa được');
  assert.match((await put([])).body.error, /ít nhất 1 ca/);
  assert.match((await put([three[0], { ...three[0], no: 9 }])).body.error, /cùng giờ/);
  assert.match((await put([{ ...three[0], dau: ['07:00', '07:00'] }])).body.error, /giờ chụp đầu ca/);

  const r = await put(three);
  assert.equal(r.status, 200, r.body.error);
  assert.deepEqual(r.body.shifts.map((s) => s.no), [1, 2, 4], 'ca mới không dùng lại số của ca đã xóa');
  const g = (await group()).groups[0];
  assert.equal(g.slots.length, 6);
  const first = g.slots.find((s) => s.shift === 1 && s.moment === 'dau');
  assert.deepEqual([first.name, first.start_time, first.deadline_min], ['Pha chế đầu ca 07h00-15h00', '06:50', 30]);
  // Báo cáo đã gửi giữ tên cũ, khung còn lại theo giờ mới, khung của ca đã xóa biến mất
  assert.equal(t.q.get('SELECT slot_name FROM sessions WHERE id = ?', sent).slot_name, 'Pha chế đầu ca 06h00-12h00');
  assert.deepEqual(names(), [
    'Pha chế cuối ca 22h30-06h00', 'Pha chế đầu ca 06h00-12h00', 'Pha chế cuối ca 07h00-15h00',
    'Pha chế đầu ca 15h00-22h30', 'Pha chế cuối ca 15h00-22h30', 'Pha chế đầu ca 22h30-06h00',
  ]);
  const three_ = ['Chốt ca 22h30-06h00', 'Chốt ca 07h00-15h00', 'Chốt ca 15h00-22h30'];
  assert.deepEqual(cash(today), three_);
  // Ngày cũ giữ 4 ca như lúc đó
  ensureCashShifts('2026-01-05');
  assert.equal(cash('2026-01-05').length, 4);
  // Chi nhánh khác vẫn 4 ca; thêm nhóm khung mới thì theo ca mới
  const main = t.q.get("SELECT branch_id FROM users WHERE phone = '0900000001'").branch_id;
  assert.equal((await t.api('/slot-groups?branch_id=' + main, { token: admin })).body.shifts.length, 4);
  const add = await t.api('/slot-groups', { token: admin, method: 'POST', body: { name: 'Phục vụ', role: 'server', moments: ['dau', 'giua', 'cuoi'], branch_id: b } });
  assert.equal(add.body.group.slots.length, 9);
  // Khung vừa đổi sang giờ đã qua thì không báo quên
  const now = new Date().toISOString();
  assert.equal(t.q.get("SELECT COUNT(*) AS n FROM sessions WHERE branch_id = ? AND closes_at < ? AND quiet = 0 AND id != ? AND slot_name LIKE 'Pha chế%'", b, now, sent).n, 0);
});
