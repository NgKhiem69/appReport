// Checklist trong khung: quản lý chọn mẫu (nhà vệ sinh / pha chế / phục vụ), nhân viên tích khi nộp, mục chưa tích báo quản lý
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, fakeJpeg } from '../../core/testing.js';

let t, manager, barista, server, branchId, tpl;
before(async () => {
  t = await startTestServer();
  [manager, barista, server] = await Promise.all(['0900000001', '0900000002', '0900000003'].map(t.login));
  branchId = t.q.get("SELECT branch_id FROM users WHERE phone = '0900000001'").branch_id;
});
after(() => t.close());

const groups = async () => (await t.api('/slot-groups?branch_id=' + branchId, { token: manager })).body.groups;
const upload = async (code, itemId, token) => {
  const form = new FormData();
  form.append('photo', new Blob([await fakeJpeg()], { type: 'image/jpeg' }), 'a.jpg');
  return t.api(`/sessions/${code}/items/${itemId}/photo`, { token, method: 'POST', form });
};

test('mẫu checklist: nhà vệ sinh (13 mục như sổ giấy), pha chế, phục vụ', async () => {
  assert.equal((await t.api('/checklist-templates', { token: barista })).status, 403);
  const r = await t.api('/checklist-templates', { token: manager });
  tpl = Object.fromEntries(r.body.templates.map((x) => [x.key, x]));
  assert.deepEqual(Object.keys(tpl), ['ve_sinh', 'pha_che', 'phuc_vu']);
  assert.equal(tpl.ve_sinh.label, 'Nhà vệ sinh');
  assert.equal(tpl.ve_sinh.items.length, 13);
  assert.equal(tpl.ve_sinh.items[0], 'Bồn cầu sạch, không ố vàng, không cặn');
  assert.equal(tpl.ve_sinh.items.at(-1), 'Đèn, quạt hút hoạt động bình thường');
});

test('khung có ảnh + checklist: tích dở vẫn lưu, nộp thiếu mục → quản lý được báo kèm sự cố', async () => {
  const g = (await groups()).find((x) => x.role === 'barista');
  assert.deepEqual(g.checklist, []);
  assert.equal((await t.api(`/slot-groups/${g.key}/checklist`, { token: barista, method: 'PUT', body: { items: ['x'] } })).status, 403);
  const set = await t.api(`/slot-groups/${g.key}/checklist`, { token: manager, method: 'PUT', body: { items: tpl.pha_che.items } });
  assert.equal(set.status, 200, set.body.error);
  assert.equal(set.body.checklist.length, tpl.pha_che.items.length);
  // Lưu lại đúng danh sách cũ → giữ nguyên id (phiên đang làm dở không mất dấu tích)
  const again = await t.api(`/slot-groups/${g.key}/checklist`, { token: manager, method: 'PUT', body: { items: tpl.pha_che.items } });
  assert.deepEqual(again.body.checklist.map((c) => c.id), set.body.checklist.map((c) => c.id));
  assert.equal((await groups()).find((x) => x.key === g.key).checklist.length, tpl.pha_che.items.length);

  const s = t.q.get("SELECT * FROM sessions WHERE role = 'barista' ORDER BY opens_at LIMIT 1");
  t.openSession(s.id);
  let d = (await t.api('/sessions/' + s.code, { token: barista })).body;
  assert.equal(d.checklist.length, 12);
  assert.ok(d.checklist.every((c) => !c.done));
  const ids = d.checklist.map((c) => c.id);
  const save = await t.api(`/sessions/${s.code}/checklist`, { token: barista, method: 'PUT', body: { done: ids.slice(0, 10), incident: 'Vòi bồn rửa rò nước' } });
  assert.equal(save.status, 200, save.body.error);
  d = (await t.api('/sessions/' + s.code, { token: barista })).body;
  assert.equal(d.checklist.filter((c) => c.done).length, 10);
  assert.equal(d.incident, 'Vòi bồn rửa rò nước');

  for (const it of d.items) assert.equal((await upload(s.code, it.id, barista)).status, 200);
  const ok = await t.api(`/sessions/${s.code}/submit`, { token: barista, method: 'POST' });
  assert.equal(ok.status, 200, ok.body.error);
  const n = (await t.api('/notifications', { token: manager })).body.items.find((x) => x.category === 've_sinh' && x.link === '/duyet');
  assert.match(n.body, /Checklist thiếu 2\/12/);
  assert.match(n.body, /Sự cố: Vòi bồn rửa rò nước/);

  // Đã nộp: sửa checklist sau đó không làm đổi kết quả đã nộp; quản lý xem được mục chưa làm
  await t.api(`/slot-groups/${g.key}/checklist`, { token: manager, method: 'PUT', body: { items: ['Chỉ còn 1 mục'] } });
  const view = (await t.api('/sessions/' + s.code, { token: manager })).body;
  assert.equal(view.checklist.length, 12);
  assert.deepEqual(view.checklist.filter((c) => !c.done).map((c) => c.text), tpl.pha_che.items.slice(10));
  assert.equal((await t.api(`/sessions/${s.code}/checklist`, { token: barista, method: 'PUT', body: { done: [] } })).status, 400);
});

test('khung chỉ có checklist (không ảnh): nộp được không cần ảnh; khung trống thì không nộp được', async () => {
  const add = await t.api('/slot-groups', { token: manager, method: 'POST', body: { name: 'Nhà vệ sinh', role: 'server', moments: ['dau'], branch_id: branchId } });
  assert.equal(add.status, 200, add.body.error);
  const g = (await groups()).find((x) => x.name === 'Nhà vệ sinh');
  const s = t.q.get('SELECT * FROM sessions WHERE slot_id = ? ORDER BY opens_at LIMIT 1', g.item_slot_id);
  t.openSession(s.id);
  const empty = await t.api(`/sessions/${s.code}/submit`, { token: server, method: 'POST' });
  assert.equal(empty.status, 400);
  assert.match(empty.body.error, /chưa có hạng mục/);

  await t.api(`/slot-groups/${g.key}/checklist`, { token: manager, method: 'PUT', body: { items: tpl.ve_sinh.items } });
  const d = (await t.api('/sessions/' + s.code, { token: server })).body;
  assert.equal(d.items.length, 0);
  assert.equal(d.checklist.length, 13);
  const r = await t.api(`/sessions/${s.code}/submit`, { token: server, method: 'POST', body: { done: d.checklist.map((c) => c.id), incident: '' } });
  assert.equal(r.status, 200, r.body.error);
  const after = (await t.api('/sessions/' + s.code, { token: manager })).body;
  assert.equal(after.submission.status, 'pending');
  assert.ok(after.checklist.every((c) => c.done));
});
