// Báo cáo ảnh: nộp, chặn nộp thiếu, duyệt, cờ cảnh báo qua nửa đêm
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, fakeJpeg } from '../../core/testing.js';

let t, barista, manager, session;
before(async () => {
  t = await startTestServer();
  barista = await t.login('0900000002');
  manager = await t.login('0900000001');
  session = t.q.get("SELECT s.* FROM sessions s WHERE s.role = 'barista' ORDER BY s.opens_at LIMIT 1");
  t.openSession(session.id);
});
after(() => t.close());

const upload = async (code, itemId) => {
  const form = new FormData();
  form.append('photo', new Blob([await fakeJpeg()], { type: 'image/jpeg' }), 'a.jpg');
  return t.api(`/sessions/${code}/items/${itemId}/photo`, { token: barista, method: 'POST', form });
};

test('nộp thiếu ảnh bị chặn, đủ ảnh thì nộp được', async () => {
  const d = (await t.api('/sessions/' + session.code, { token: barista })).body;
  assert.equal(d.can_edit, true);
  assert.equal((await upload(session.code, d.items[0].id)).status, 200);
  const early = await t.api(`/sessions/${session.code}/submit`, { token: barista, method: 'POST' });
  assert.equal(early.status, 400);
  assert.match(early.body.error, /Còn thiếu ảnh/);
  for (const it of d.items.slice(1)) assert.equal((await upload(session.code, it.id)).status, 200);
  const ok = await t.api(`/sessions/${session.code}/submit`, { token: barista, method: 'POST' });
  assert.equal(ok.status, 200);
});

test('khung đang mở: chuông báo cho đúng vai trò', async () => {
  const { notificationTick } = await import('../notifications/events.js');
  await notificationTick();
  const items = (await t.api('/notifications', { token: barista })).body.items;
  assert.ok(items.some((x) => x.title.startsWith(session.slot_name) && /Đang mở/.test(x.body)));
  const server = await t.login('0900000003');
  assert.ok(!(await t.api('/notifications', { token: server })).body.items.some((x) => x.title.startsWith(session.slot_name)));
});

test('chỉ quản lý được duyệt, Không đạt phải có lý do', async () => {
  const sub = (await t.api('/sessions/' + session.code, { token: manager })).body.submission;
  assert.equal((await t.api('/reviews/' + sub.id, { token: barista, method: 'POST', body: { status: 'approved' } })).status, 403);
  const queue = (await t.api('/reviews?status=pending', { token: manager })).body.submissions.find((x) => x.id === sub.id);
  assert.ok(queue.photos.length > 0 && queue.photos.length <= 3, 'hàng chờ có tối đa 3 ảnh thu nhỏ');
  assert.ok(queue.photos.every((u) => u.startsWith('/uploads/')));
  const noNote = await t.api('/reviews/' + sub.id, { token: manager, method: 'POST', body: { status: 'rejected' } });
  assert.equal(noNote.status, 400);
  const ok = await t.api('/reviews/' + sub.id, { token: manager, method: 'POST', body: { status: 'approved' } });
  assert.equal(ok.status, 200);
  // Chuông: quản lý có mục "đã xử lý", người nộp nhận kết quả, phục vụ không thấy gì của pha chế
  const n = (await t.api('/notifications', { token: manager })).body.items.find((x) => x.category === 've_sinh' && x.title.startsWith(session.slot_name));
  assert.ok(n, 'quản lý thấy báo cáo vừa nộp');
  assert.equal(n.handled, true);
  const mine = (await t.api('/notifications', { token: barista })).body.items;
  assert.ok(mine.some((x) => x.title === session.slot_name && /^Đạt/.test(x.body)));
  const server = await t.login('0900000003');
  assert.ok(!(await t.api('/notifications', { token: server })).body.items.some((x) => x.title.startsWith(session.slot_name)));
});

test('ca 18h-24h: đầu ca nhận 18h00–18h15, cuối ca 23h45–24h00, ngoài giờ AI đánh dấu', async () => {
  const { computeFlags } = await import('./checks.js');
  const { sessionTimes } = await import('./sessions.js');
  const { groupSlotDefs } = await import('../manage/shifts.js');
  const defs = groupSlotDefs('Pha chế');
  assert.equal(defs.length, 8);
  const dau = defs.find((d) => d.name === 'Pha chế đầu ca 18h00-24h00');
  const cuoi = defs.find((d) => d.name === 'Pha chế cuối ca 18h00-24h00');
  assert.equal(dau.start_time, '18:00');
  assert.equal(cuoi.start_time, '23:45');
  assert.equal(groupSlotDefs('X', ['giua']).find((d) => d.shift === 3).start_time, '21:00');
  const s = sessionTimes(dau, '2026-12-09');
  assert.equal(s.opens_at, '2026-12-09T11:00:00.000Z'); // 18h00 VN
  assert.equal(s.closes_at, '2026-12-09T11:15:00.000Z'); // 18h15 VN
  const ai = (time, date = '09/12/2026') => ({ same_place: true, stamp: { has_stamp: true, date, time } });
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('18:00')), []);
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('18:15')), []);
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('17:55')), ['ngoai_gio']);
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('18:20')), ['ngoai_gio']);
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('18:05', '08/12/2026')), ['sai_ngay']);
});

test('khung 23h45–00h15 vắt qua nửa đêm không bị báo sai ngày', async () => {
  const { computeFlags } = await import('./checks.js');
  const s = { opens_at: '2026-12-08T16:45:00.000Z', deadline_at: '2026-12-08T17:00:00.000Z', closes_at: '2026-12-08T17:15:00.000Z' };
  const ai = (date, time) => ({ same_place: true, stamp: { has_stamp: true, date, time } });
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('08/12/2026', '23:50')), []);
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('09/12/2026', '00:10')), ['chup_tre']);
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('09/12/2026', '00:20')), ['ngoai_gio']);
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('07/12/2026', '23:50')), ['sai_ngay']);
});

test('đạt khi giống ảnh mẫu từ 40% và giờ trên ảnh trong khung', async () => {
  const { decideVerdict } = await import('./checks.js');
  assert.equal(decideVerdict({ score: 40 }, []), 'dat');
  assert.equal(decideVerdict({ score: 39 }, []), 'xem_lai');
  assert.equal(decideVerdict({ score: 90 }, ['ngoai_gio']), 'xem_lai');
  assert.equal(decideVerdict({ score: 90 }, ['khong_dau_thoi_gian']), 'xem_lai');
  assert.equal(decideVerdict({ score: 90 }, ['khac_vi_tri']), 'xem_lai');
  assert.equal(decideVerdict({ score: 90 }, ['anh_trung_lap']), 'dat'); // chỉ cảnh báo, quản lý tự xem
  assert.equal(decideVerdict({ score: 90 }, ['chup_tre']), 'dat'); // trễ trong 15 phút vẫn đạt
});
