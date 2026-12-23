// Chốt ca thu ngân: gửi, khóa sau khi gửi, trả lại, xác nhận, tự lấy số ca trước
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../../core/testing.js';

let t, cashier, manager, barista, c1, c2;
before(async () => {
  t = await startTestServer();
  [cashier, manager, barista] = await Promise.all(['0900000004', '0900000001', '0900000002'].map(t.login));
  await t.api('/cash', { token: cashier }); // tạo 4 ca chốt hôm nay
  const [s1, s2] = t.q.all('SELECT * FROM cash_shifts WHERE date = (SELECT MAX(date) FROM cash_shifts) ORDER BY opens_at LIMIT 2');
  // Mở 2 ca chốt (ca 1 mở trước ca 2) bằng cách dời giờ
  const ago = (m) => new Date(Date.now() - m * 60000).toISOString();
  const later = (m) => new Date(Date.now() + m * 60000).toISOString();
  t.q.run('UPDATE cash_shifts SET opens_at = ?, deadline_at = ?, closes_at = ? WHERE id = ?', ago(20), later(30), later(60), s1.id);
  t.q.run('UPDATE cash_shifts SET opens_at = ?, deadline_at = ?, closes_at = ? WHERE id = ?', ago(10), later(30), later(60), s2.id);
  [c1, c2] = [s1.code, s2.code];
});
after(() => t.close());

const MONEY = { opening_cash: 2000000, cash_sales: 4301000, transfer: 4780000, closing_cash: 6301000 };
const items = async () =>
  (await t.api('/cash/' + c1, { token: cashier })).body.closing.items.map((it, i) => ({ id: it.id, opening: 20 + i, imported: i === 0 ? 5 : null, actual: 18 + i }));

test('ca chốt thu ngân riêng: 4 ca/ngày, không phụ thuộc khung ảnh', async () => {
  const d = (await t.api('/cash', { token: cashier })).body;
  assert.equal(d.shifts.filter((x) => x.date === d.date).length, 4);
  assert.deepEqual(t.q.all('SELECT slot_name FROM cash_shifts WHERE date = ? ORDER BY shift_no', d.date).map((x) => x.slot_name),
    ['Chốt ca 00h00-06h00', 'Chốt ca 06h00-12h00', 'Chốt ca 12h00-18h00', 'Chốt ca 18h00-24h00']);
  const { cashShiftTimes } = await import('./shifts.js');
  const { DEFAULT_SHIFTS } = await import('../manage/shifts.js');
  const tm = cashShiftTimes('2026-12-09', DEFAULT_SHIFTS[3]); // ca 18h-24h: mở 23h30, hạn 0h30, trễ đến 1h00
  assert.equal(tm.opens_at, '2026-12-09T16:30:00.000Z');
  assert.equal(tm.deadline_at, '2026-12-09T17:30:00.000Z');
  assert.equal(tm.closes_at, '2026-12-09T18:00:00.000Z');
});

test('chỉ thu ngân / quản lý vào được mục Thu ngân', async () => {
  assert.equal((await t.api('/cash', { token: barista })).status, 403);
  assert.equal((await t.api('/cash', { token: cashier })).status, 200);
});

test('gửi thiếu thông tin bị chặn, đủ thì gửi được và két khớp', async () => {
  const bad = await t.api(`/cash/${c1}/submit`, { token: cashier, method: 'POST', body: { money: { opening_cash: 1 }, items: await items() } });
  assert.equal(bad.status, 400);
  const ok = await t.api(`/cash/${c1}/submit`, { token: cashier, method: 'POST', body: { money: MONEY, items: await items() } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.closing.status, 'submitted');
  assert.equal(ok.body.closing.cash_diff, 0);
  assert.equal(ok.body.closing.items[0].sold, 7); // 20 + 5 − 18
});

test('đã gửi thì thu ngân không sửa được và không tự xác nhận', async () => {
  assert.equal((await t.api('/cash/' + c1, { token: cashier, method: 'PUT', body: { money: {}, items: [] } })).status, 400);
  assert.equal((await t.api(`/cash/${c1}/confirm`, { token: cashier, method: 'POST', body: { stock_match: true } })).status, 403);
});

test('quản lý trả lại → thu ngân gửi lại → quản lý xác nhận', async () => {
  const back = await t.api(`/cash/${c1}/confirm`, { token: manager, method: 'POST', body: { action: 'reopen', note: 'sửa snack' } });
  assert.equal(back.body.closing.status, 'draft');
  await t.api(`/cash/${c1}/submit`, { token: cashier, method: 'POST', body: { money: MONEY, items: await items() } });
  const noNote = await t.api(`/cash/${c1}/confirm`, { token: manager, method: 'POST', body: { stock_match: false } });
  assert.equal(noNote.status, 400);
  const ok = await t.api(`/cash/${c1}/confirm`, { token: manager, method: 'POST', body: { stock_match: true } });
  assert.equal(ok.body.closing.status, 'confirmed');
  assert.equal(ok.body.closing.stock_match, 1);
});

test('ca sau tự lấy tiền đầu ca và tồn đầu từ ca trước, thu ngân không sửa được', async () => {
  const d = (await t.api('/cash/' + c2, { token: cashier })).body.closing;
  assert.equal(d.money.opening_cash, 6301000);
  assert.equal(d.items[0].opening, 18);
  const saved = await t.api('/cash/' + c2, { token: cashier, method: 'PUT', body: { money: { opening_cash: 1, cash_sales: 100000 }, items: [] } });
  assert.equal(saved.body.closing.money.opening_cash, 6301000);
  assert.equal(saved.body.closing.expected_cash, 6401000);
});

test('kiểm tra lỗi ngay khi nhập: két thiếu, đồ khô thừa, số lẻ', async () => {
  const its = (await items()).map((x, i) => (i === 1 ? { ...x, actual: 99 } : x));
  const r = await t.api(`/cash/${c2}/check`, {
    token: cashier,
    method: 'POST',
    body: { money: { cash_sales: 900000, transfer: 100500, closing_cash: 7165000 }, items: its },
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.cash_diff, -36000); // 6.301.000 + 900.000 − 7.165.000
  assert.equal(r.body.mismatch, 'lech_tien_do_kho');
  const texts = r.body.issues.map((i) => i.text).join('\n');
  assert.match(texts, /Két thiếu 36\.000đ/);
  assert.match(texts, /thừa 80/); // tồn đầu lấy từ ca trước 19 + 0 − 99
  assert.match(texts, /Chuyển khoản .*số lẻ/);
});

test('phiếu lệch: phải ghi lý do mới gửi được, quản lý thấy số phiếu chờ', async () => {
  const body = { money: { cash_sales: 900000, transfer: 100000, closing_cash: 7165000 }, items: await items() };
  const noNote = await t.api(`/cash/${c2}/submit`, { token: cashier, method: 'POST', body });
  assert.equal(noNote.status, 400);
  const ok = await t.api(`/cash/${c2}/submit`, { token: cashier, method: 'POST', body: { ...body, note: 'Trả thiếu tiền thối' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.closing.mismatch, 'lech_tien');
  assert.equal(ok.body.closing.ai_status, 'skipped'); // test không bật AI
  assert.equal((await t.api('/todo', { token: manager })).body.cash, 1);
  const list = (await t.api('/cash', { token: manager })).body.shifts.find((x) => x.code === c2);
  assert.equal(list.mismatch, 'lech_tien');
});

test('yêu cầu sửa: bắt buộc lý do, thu ngân sửa được tới hạn dù đã hết giờ ca', async () => {
  const sid = t.q.get('SELECT id FROM cash_shifts WHERE code = ?', c2).id;
  const ago = (m) => new Date(Date.now() - m * 60000).toISOString();
  t.q.run('UPDATE cash_shifts SET deadline_at = ?, closes_at = ? WHERE id = ?', ago(3), ago(1), sid); // ca đã hết giờ
  assert.equal((await t.api('/cash/' + c2, { token: cashier })).body.can_edit, false);
  const noNote = await t.api(`/cash/${c2}/confirm`, { token: manager, method: 'POST', body: { action: 'reopen' } });
  assert.equal(noNote.status, 400);
  const fix = await t.api(`/cash/${c2}/confirm`, { token: manager, method: 'POST', body: { action: 'reopen', note: 'Đếm lại két', hours: 6 } });
  assert.ok(fix.body.closing.fix_deadline);
  assert.equal((await t.api('/cash/' + c2, { token: cashier })).body.can_edit, true);
  const again = await t.api(`/cash/${c2}/submit`, {
    token: cashier,
    method: 'POST',
    body: { money: { cash_sales: 900000, transfer: 100000, closing_cash: 7201000 }, items: await items(), cash_counts: { 500000: 14, 200000: 1, 1000: 1, 7: 3 } },
  });
  assert.equal(again.status, 200, again.body.error);
  assert.equal(again.body.closing.mismatch, 'khop');
  assert.equal(again.body.closing.edit_count, 1);
  assert.deepEqual(again.body.closing.cash_counts, { 1000: 1, 200000: 1, 500000: 14 }); // bỏ mệnh giá không hợp lệ
  assert.equal((await t.api('/todo', { token: manager })).body.cash, 0);
});

test('sổ đồ khô: báo chưa đếm, thừa, lệch tồn đầu – giống sổ tồn quầy', async () => {
  const its = await items();
  const r = await t.api(`/cash/${c2}/check`, {
    token: manager, method: 'POST',
    body: { money: MONEY, items: its.map((x, i) => (i === 0 ? { ...x, opening: 5 } : i === 2 ? { ...x, actual: null } : x)) },
  });
  const byCode = Object.groupBy(r.body.issues.filter((i) => i.kind === 'do_kho'), (i) => i.code);
  assert.match(byCode.dau_lech[0].text, /tồn đầu 5 nhưng ca trước đếm còn 18/);
  assert.ok(byCode.dau_lech[0].item_id);
  assert.match(byCode.thieu[0].text, /1 món chưa đếm/);
  assert.equal(byCode.thieu[0].level, 'warn');
});

test('thu ngân xin sửa phiếu đã khóa → quản lý duyệt → sửa, gửi lại, quản lý được báo chi tiết đồ khô', async () => {
  // c1 đã xác nhận: thu ngân không sửa được, chỉ xin sửa
  let d = (await t.api('/cash/' + c1, { token: cashier })).body;
  assert.equal(d.can_edit, false);
  assert.equal(d.can_ask_edit, true);
  assert.equal((await t.api(`/cash/${c1}/edit-request`, { token: cashier, method: 'POST', body: { reason: ' ' } })).status, 400);
  const ask = await t.api(`/cash/${c1}/edit-request`, { token: cashier, method: 'POST', body: { reason: 'Đếm nhầm bánh quy' } });
  assert.equal(ask.status, 200, ask.body.error);
  assert.equal((await t.api(`/cash/${c1}/edit-request`, { token: cashier, method: 'POST', body: { reason: 'lần 2' } })).status, 400);
  assert.equal((await t.api('/cash/' + c1, { token: cashier })).body.my_request.status, 'pending');
  const bell = (await t.api('/notifications', { token: manager })).body.items.find((n) => n.title.startsWith('Xin sửa'));
  assert.match(bell.body, /Đếm nhầm bánh quy/);

  const m = (await t.api('/cash/' + c1, { token: manager })).body;
  assert.equal(m.edit_requests.length, 1);
  assert.equal((await t.api('/cash/edit-requests/' + m.edit_requests[0].id, { token: cashier, method: 'POST', body: { action: 'approve' } })).status, 403);
  const ok = await t.api('/cash/edit-requests/' + m.edit_requests[0].id, { token: manager, method: 'POST', body: { action: 'approve', hours: 2 } });
  assert.equal(ok.status, 200, ok.body.error);
  d = (await t.api('/cash/' + c1, { token: cashier })).body;
  assert.equal(d.can_edit, true);
  assert.equal(d.closing.status, 'draft');
  assert.ok((await t.api('/notifications', { token: cashier })).body.items.some((n) => n.title.startsWith('Được sửa')));

  const its = (await items()).map((x, i) => (i === 1 ? { ...x, actual: 99 } : x));
  const again = await t.api(`/cash/${c1}/submit`, { token: cashier, method: 'POST', body: { money: MONEY, items: its, note: 'Nhập thêm chưa ghi' } });
  assert.equal(again.status, 200, again.body.error);
  assert.equal(again.body.closing.mismatch, 'lech_do_kho');
  const n = (await t.api('/notifications', { token: manager })).body.items.find((x) => x.link === '/thu-ngan?s=' + c1 && !x.title.startsWith('Xin sửa'));
  assert.match(n.body, /Đồ khô: 1 sai – .*thừa 78/);
});

test('quản trị chọn chi nhánh: chỉ thấy ca chốt của chi nhánh đó', async () => {
  const admin = await t.login('0900000000');
  const b2 = (await t.api('/branches', { token: admin, method: 'POST', body: { name: 'Chi nhánh thu ngân 2' } })).body.branch.id;
  const main = t.q.get("SELECT branch_id FROM users WHERE phone = '0900000004'").branch_id;
  const all = (await t.api('/cash', { token: admin })).body.shifts;
  const one = (await t.api('/cash?branch_id=' + b2, { token: admin })).body.shifts;
  const mine = (await t.api('/cash?branch_id=' + main, { token: admin })).body.shifts;
  assert.ok(one.length >= 4 && mine.length >= 4);
  assert.equal(all.length, one.length + mine.length);
  assert.ok(one.every((x) => x.branch_name === 'Chi nhánh thu ngân 2'));
  // Thu ngân chi nhánh chính không xem được chi nhánh khác dù gửi branch_id
  const c = (await t.api('/cash?branch_id=' + b2, { token: cashier })).body.shifts;
  assert.ok(c.every((x) => x.branch_name !== 'Chi nhánh thu ngân 2'));
  assert.equal((await t.api('/cash/history?branch_id=' + b2, { token: admin })).status, 200);
});

test('xem theo tháng: thu ngân thấy từng ngày đã qua trong tháng, 4 ca/ngày, ca đã gửi có kết quả khớp/lệch', async () => {
  assert.equal((await t.api('/cash/month', { token: barista })).status, 403);
  const date = t.q.get('SELECT date FROM cash_shifts WHERE code = ?', c1).date;
  const r = await t.api('/cash/month?month=' + date.slice(0, 7), { token: cashier });
  assert.equal(r.status, 200, r.body?.error);
  const day = r.body.days.find((d) => d.date === date);
  assert.equal(day.shifts.length, 4);
  const s1 = day.shifts.find((s) => s.code === c1);
  assert.notEqual(s1.status, 'draft');
  assert.ok(s1.mismatch);
  // đủ số liệu để xem chi tiết ngày (tab Lịch sử) mà không phải mở phiếu
  const c = t.q.get('SELECT c.* FROM cash_closings c JOIN cash_shifts s ON s.id = c.shift_id WHERE s.code = ?', c1);
  assert.equal(s1.transfer, c.transfer);
  assert.equal(s1.closing_cash, c.closing_cash);
  assert.ok(s1.submitted_at);
  assert.equal(typeof s1.closed, 'boolean');
  assert.equal(s1.issues_json, undefined);
  const draft = day.shifts.find((s) => s.status === 'draft');
  if (draft) assert.equal(draft.transfer, undefined, 'ca chưa gửi không lộ số nháp');
  assert.equal(day.cash_sales, t.q.get(
    "SELECT COALESCE(SUM(c.cash_sales), 0) AS v FROM cash_closings c JOIN cash_shifts s ON s.id = c.shift_id WHERE s.date = ? AND s.branch_id = ? AND c.status != 'draft'",
    date, t.q.get('SELECT branch_id FROM cash_shifts WHERE code = ?', c1).branch_id,
  ).v);
  assert.ok(r.body.days.every((d) => d.date <= date && d.date.startsWith(date.slice(0, 7))));
  assert.equal((await t.api('/cash/month?month=2999-01', { token: cashier })).status, 400);
});

test('file Excel chốt ca tháng: đúng số phiếu, tổng tiền; chỉ quản lý tải, chỉ quản trị tổng hợp tháng đã qua', async () => {
  const ExcelJS = (await import('exceljs')).default;
  const { exportCashMonth } = await import('./exports.js');
  const { EXPORT_DIR } = await import('../stock/exports.js');
  const s = t.q.get('SELECT date, branch_id FROM cash_shifts WHERE code = ?', c1);
  const month = s.date.slice(0, 7);
  const sent = t.q.all(
    "SELECT c.* FROM cash_closings c JOIN cash_shifts s ON s.id = c.shift_id WHERE s.branch_id = ? AND substr(s.date, 1, 7) = ? AND c.status != 'draft'",
    s.branch_id, month,
  );
  assert.ok(sent.length >= 1);
  const e = await exportCashMonth(s.branch_id, month);
  assert.equal(e.closing_count, sent.length);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(`${EXPORT_DIR}/${e.file}`);
  assert.deepEqual(wb.worksheets.map((w) => w.name), ['Tổng hợp theo ngày', 'Từng ca', 'Sổ đồ khô', 'Đơn xin sửa']);
  assert.equal(wb.getWorksheet('Từng ca').rowCount, sent.length + 1);
  const sum = wb.getWorksheet('Tổng hợp theo ngày');
  const last = sum.getRow(sum.rowCount);
  assert.equal(last.getCell(1).value, 'Cả tháng');
  assert.equal(last.getCell(3).value, sent.reduce((a, c) => a + (c.cash_sales || 0), 0));
  assert.ok(wb.getWorksheet('Đơn xin sửa').rowCount >= 2, 'có đơn xin sửa từ test trước');

  assert.equal((await t.api('/cash/exports', { token: cashier })).status, 403);
  const list = await t.api('/cash/exports', { token: manager });
  assert.equal(list.status, 200);
  assert.ok(list.body.exports.some((x) => x.id === e.id && x.closing_count === sent.length));
  assert.equal((await t.api(`/cash/exports/${e.id}/file`, { token: cashier })).status, 403);
  assert.equal((await t.api(`/cash/exports/${e.id}/file`, { token: manager })).status, 200);
  assert.ok((await t.api('/notifications', { token: manager })).body.items.some((n) => n.title.startsWith('File Excel chốt ca')));

  assert.equal((await t.api('/cash/exports', { token: manager, method: 'POST', body: { month: '2026-01' } })).status, 403);
  const admin = await t.login('0900000000');
  assert.equal((await t.api('/cash/exports', { token: admin, method: 'POST', body: { month } })).status, 400, 'tháng chưa qua');
  const empty = await t.api('/cash/exports', { token: admin, method: 'POST', body: { month: '2020-01' } });
  assert.equal(empty.status, 400);
  assert.match(empty.body.error, /chưa có phiếu/);
});
