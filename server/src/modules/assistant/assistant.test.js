// Trợ lý AI: trả lời theo dữ liệu đã lọc quyền, chuyển quản lý khi không biết, kiến thức, Zalo
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../../core/testing.js';

let t, admin, manager, barista, server, ai, prompts;
before(async () => {
  t = await startTestServer();
  [admin, manager, barista, server] = await Promise.all(['0900000000', '0900000001', '0900000002', '0900000003'].map(t.login));
  ai = await import('./ai.js');
  prompts = [];
  ai.__setAnswererForTest((system, history, question) => {
    prompts.push({ system, history, question });
    if (/nghỉ phép/.test(question)) return { answer: 'Việc này cần quản lý quyết định, mình đã chuyển câu hỏi.', escalate: true };
    return { answer: 'Trả lời: ' + question, escalate: false };
  });
});
after(() => {
  ai.__setAnswererForTest(null);
  t.close();
});

test('hỏi trong app: AI nhận hướng dẫn + dữ liệu đã lọc theo quyền, lưu lịch sử', async () => {
  // Sổ quầy hôm nay có sai sót (chỉ quản lý được thấy)
  const s = (await t.api('/stock/quay/sheet', { token: manager })).body.sheet;
  await t.api(`/stock/sheets/${s.code}/submit`, { token: manager, method: 'POST', body: { lines: [{ item_id: s.lines[0].item_id, opening: 1, closing: 5 }] } });

  const r = await t.api('/assistant/ask', { token: barista, method: 'POST', body: { text: 'Ca này tôi còn khung nào chưa nộp?' } });
  assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.answer, 'Trả lời: Ca này tôi còn khung nào chưa nộp?');
  assert.deepEqual(r.body.messages.map((m) => m.role), ['user', 'assistant']);
  const p = prompts.at(-1).system;
  assert.match(p, /HƯỚNG DẪN APP/);
  assert.match(p, /Người hỏi: Trần Thanh Tân – Pha chế/);
  assert.match(p, /Sổ tồn bar/);
  assert.match(p, /Sổ tồn quầy \d\d\/\d\d: đã gửi/);
  assert.ok(!/tồn cuối 5 nhiều hơn/.test(p), 'pha chế không thấy sai sót');
  assert.ok(!/Phục vụ\)/.test(p), 'không thấy khung của vai trò khác');
  assert.ok(!/Chốt ca thu ngân/.test(p), 'không phải thu ngân thì không thấy chốt ca');

  await t.api('/assistant/ask', { token: manager, method: 'POST', body: { text: 'Hôm nay thế nào?' } });
  const pm = prompts.at(-1).system;
  assert.match(pm, /Chốt ca thu ngân hôm nay/);
  assert.match(pm, /1 sai sót: .*tồn cuối 5 nhiều hơn/);

  // Câu sau có lịch sử câu trước
  await t.api('/assistant/ask', { token: barista, method: 'POST', body: { text: 'Còn sổ bar?' } });
  assert.deepEqual(prompts.at(-1).history.map((h) => h.role), ['user', 'assistant']);
});

test('AI không trả lời được → chuyển quản lý; quản lý trả lời + lưu vào kiến thức → AI dùng lần sau', async () => {
  const r = await t.api('/assistant/ask', { token: server, method: 'POST', body: { text: 'Em xin nghỉ phép thứ 7 được không?' } });
  assert.equal(r.body.escalated, true);
  const n = (await t.api('/notifications', { token: manager })).body.items.find((x) => x.category === 'hoi_dap');
  assert.ok(n?.needs_action);
  assert.match(n.body, /nghỉ phép/);
  assert.ok(!(await t.api('/notifications', { token: barista })).body.items.some((x) => x.category === 'hoi_dap'));

  assert.equal((await t.api('/assistant/escalations', { token: server })).status, 403);
  const list = (await t.api('/assistant/escalations', { token: manager })).body.items;
  assert.equal(list.length, 1);
  const ans = await t.api(`/assistant/escalations/${list[0].id}/answer`, {
    token: manager, method: 'POST', body: { text: 'Báo trước 3 ngày qua quản lý ca.', save_title: 'Xin nghỉ phép' },
  });
  assert.equal(ans.status, 200, ans.body.error);
  assert.equal(ans.body.items.length, 0);
  const mine = (await t.api('/assistant', { token: server })).body.messages;
  assert.equal(mine.at(-1).role, 'manager');
  assert.match(mine.at(-1).text, /Báo trước 3 ngày/);
  assert.ok((await t.api('/notifications', { token: server })).body.items.some((x) => /đã trả lời câu hỏi/.test(x.title)));

  await t.api('/assistant/ask', { token: barista, method: 'POST', body: { text: 'Quy định gì?' } });
  assert.match(prompts.at(-1).system, /### Xin nghỉ phép\nHỏi: Em xin nghỉ phép/);
});

test('kiến thức: quản lý soạn, nhân viên không sửa được; xóa lịch sử chat', async () => {
  assert.equal((await t.api('/assistant/knowledge', { token: barista, method: 'POST', body: { title: 'x', content: 'y' } })).status, 403);
  const k = await t.api('/assistant/knowledge', { token: manager, method: 'POST', body: { title: 'Giờ mở cửa', content: 'Quán mở 24/24.' } });
  assert.equal(k.status, 200, k.body.error);
  const id = k.body.items.find((x) => x.title === 'Giờ mở cửa').id;
  const up = await t.api('/assistant/knowledge/' + id, { token: manager, method: 'PUT', body: { title: 'Giờ mở cửa', content: 'Quán mở 7h–24h.' } });
  assert.ok(up.body.items.some((x) => x.content === 'Quán mở 7h–24h.'));
  assert.equal((await t.api('/assistant/history', { token: barista, method: 'DELETE' })).status, 200);
  assert.equal((await t.api('/assistant', { token: barista })).body.messages.length, 0);
});

test('không có AI: tìm trong kiến thức theo từ khóa, không thấy thì chuyển quản lý', async () => {
  ai.__setAnswererForTest(null); // khi test không có khóa Gemini
  const r = await t.api('/assistant/ask', { token: barista, method: 'POST', body: { text: 'Giờ mở cửa của quán?' } });
  assert.match(r.body.answer, /7h–24h/);
  const r1 = await t.api('/assistant/ask', { token: barista, method: 'POST', body: { text: 'Quán mở cửa lúc mấy giờ vậy?' } });
  assert.match(r1.body.answer, /7h–24h/);
  const r3 = await t.api('/assistant/ask', { token: barista, method: 'POST', body: { text: 'Muốn xin nghỉ phép thì sao?' } });
  assert.equal(r3.body.answer, 'Báo trước 3 ngày qua quản lý ca.');
  const r2 = await t.api('/assistant/ask', { token: barista, method: 'POST', body: { text: 'abc xyz' } });
  assert.equal(r2.body.escalated, true);
  ai.__setAnswererForTest((s, h, q) => ({ answer: 'Trả lời: ' + q, escalate: false }));
});

test('Zalo: người lạ không được trả lời; gửi đúng mã liên kết mới tự trả lời; nhóm chỉ khi được @nhắc', async () => {
  const { __useFakeApiForTest } = await import('../zalo/client.js');
  const { handleZaloMessage } = await import('./zalo-bot.js');
  const sent = [];
  __useFakeApiForTest({ sendMessage: async (msg, thread, type) => sent.push({ msg: msg.msg, thread, type }), getOwnId: () => 'test' });
  assert.equal((await t.api('/assistant/zalo-link', { token: barista, method: 'POST' })).status, 400, 'chưa bật bot');
  assert.equal((await t.api('/assistant/settings', { token: manager, method: 'PUT', body: { zalo_bot: true } })).status, 403);
  assert.equal((await t.api('/assistant/settings', { token: admin, method: 'PUT', body: { zalo_bot: true } })).body.zalo.bot_enabled, true);

  const dm = (uid, content) => ({ type: 0, threadId: uid, isSelf: false, data: { uidFrom: uid, content } });
  // Người lạ nhắn gì bot cũng im lặng – kể cả 6 số bất kỳ khi không ai đang chờ liên kết
  await handleZaloMessage(dm('z1', 'chào bot'));
  await handleZaloMessage(dm('z1', 'alo, có ai không'));
  await handleZaloMessage(dm('z1', '123456'));
  await handleZaloMessage({ type: 1, threadId: 'g1', isSelf: false, data: { uidFrom: 'z9', content: '@Bot hỏi tí', mentions: [{ uid: 'test', pos: 0, len: 4 }] } });
  assert.equal(sent.length, 0, 'không trả lời người chưa liên kết');

  const { code } = (await t.api('/assistant/zalo-link', { token: barista, method: 'POST' })).body;
  await handleZaloMessage(dm('z1', '000000'));
  assert.match(sent.at(-1).msg, /Mã không đúng/);
  await handleZaloMessage(dm('z1', code));
  assert.match(sent.at(-1).msg, /Đã liên kết Zalo với tài khoản Trần Thanh Tân/);
  assert.equal((await t.api('/assistant', { token: barista })).body.zalo.linked, true);

  await handleZaloMessage(dm('z1', 'Sổ bar ghi lúc mấy giờ?'));
  assert.equal(sent.at(-1).msg, 'Trả lời: Sổ bar ghi lúc mấy giờ?');
  assert.equal(sent.at(-1).thread, 'z1');
  assert.ok((await t.api('/assistant', { token: barista })).body.messages.some((m) => m.channel === 'zalo'));

  // Nhóm: không @nhắc thì im lặng; @nhắc thì trả lời vào nhóm
  const n = sent.length;
  const grp = (content, mentions) => ({ type: 1, threadId: 'g1', isSelf: false, data: { uidFrom: 'z1', content, mentions } });
  await handleZaloMessage(grp('mọi người ơi', []));
  assert.equal(sent.length, n);
  await handleZaloMessage(grp('@Bot giờ ghi sổ?', [{ uid: 'test', pos: 0, len: 4 }]));
  assert.equal(sent.at(-1).msg, 'Trả lời: giờ ghi sổ?');
  assert.equal(sent.at(-1).thread, 'g1');

  // Tắt bot thì không trả lời
  await t.api('/assistant/settings', { token: admin, method: 'PUT', body: { zalo_bot: false } });
  await handleZaloMessage(dm('z1', 'còn đó không'));
  assert.equal(sent.at(-1).msg, 'Trả lời: giờ ghi sổ?');
});

test('giới hạn số câu mỗi giờ', async () => {
  const { MAX_PER_HOUR } = await import('./service.js');
  const uid = t.q.get("SELECT id FROM users WHERE phone = '0900000003'").id;
  const ts = new Date().toISOString();
  for (let i = 0; i < MAX_PER_HOUR; i++) t.q.run("INSERT INTO ai_chats (user_id, role, text, created_at) VALUES (?, 'user', 'x', ?)", uid, ts);
  const r = await t.api('/assistant/ask', { token: server, method: 'POST', body: { text: 'nữa' } });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /trong 1 giờ qua/);
});
