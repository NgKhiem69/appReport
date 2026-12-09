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

test('chỉ quản lý được duyệt, Không đạt phải có lý do', async () => {
  const sub = (await t.api('/sessions/' + session.code, { token: manager })).body.submission;
  assert.equal((await t.api('/reviews/' + sub.id, { token: barista, method: 'POST', body: { status: 'approved' } })).status, 403);
  const noNote = await t.api('/reviews/' + sub.id, { token: manager, method: 'POST', body: { status: 'rejected' } });
  assert.equal(noNote.status, 400);
  const ok = await t.api('/reviews/' + sub.id, { token: manager, method: 'POST', body: { status: 'approved' } });
  assert.equal(ok.status, 200);
});

test('pha chế đầu ca 6h-12h: chỉ nhận giờ trên ảnh 6h00–6h15, gửi trễ vẫn xét theo giờ chụp', async () => {
  const { computeFlags } = await import('./checks.js');
  const { sessionTimes } = await import('./sessions.js');
  const { shiftSlotDefs } = await import('../manage/shifts.js');
  const dau = shiftSlotDefs('barista').find((d) => d.name === 'Pha chế đầu ca 06h-12h');
  const cuoi = shiftSlotDefs('barista').find((d) => d.name === 'Pha chế cuối ca 06h-12h');
  assert.equal(dau.start_time, '06:00');
  assert.equal(cuoi.start_time, '11:45');
  const s = sessionTimes(dau, '2026-12-09');
  assert.equal(s.opens_at, '2026-12-08T23:00:00.000Z'); // 6h00 VN
  assert.equal(s.deadline_at, '2026-12-08T23:15:00.000Z'); // 6h15 VN
  const ai = (time, date = '09/12/2026') => ({ same_place: true, stamp: { has_stamp: true, date, time } });
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('06:00')), []);
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('06:15')), []);
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('05:50')), ['ngoai_gio']);
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('06:20')), ['ngoai_gio']);
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('06:10', '08/12/2026')), ['sai_ngay']);
});

test('khung 23h45–24h00 vắt qua nửa đêm không bị báo sai ngày', async () => {
  const { computeFlags } = await import('./checks.js');
  const s = { opens_at: '2026-12-08T16:45:00.000Z', deadline_at: '2026-12-08T17:00:00.000Z' }; // 23:45 → 00:00 VN
  const ai = (date, time) => ({ same_place: true, stamp: { has_stamp: true, date, time } });
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('08/12/2026', '23:50')), []);
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('09/12/2026', '00:00')), []);
  assert.deepEqual(computeFlags({ id: 0 }, s, ai('09/12/2026', '00:10')), ['ngoai_gio']);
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
});
