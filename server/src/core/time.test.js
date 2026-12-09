// Test đơn vị: tính giờ Việt Nam (không cần CSDL)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vnDateStr, vnAt, isHHmm, parseVnDate, parseHHmm, vnWeekday } from './time.js';

test('vnAt tính đúng giờ VN (UTC+7)', () => {
  assert.equal(vnAt('2026-12-09', '06:00').toISOString(), '2026-12-08T23:00:00.000Z');
});

test('vnDateStr đổi ngày lúc 0h giờ VN, không theo UTC', () => {
  assert.equal(vnDateStr(new Date('2026-12-08T17:30:00Z')), '2026-12-09'); // 00:30 VN
  assert.equal(vnDateStr(new Date('2026-12-08T16:30:00Z')), '2026-12-08'); // 23:30 VN
});

test('vnWeekday: 0 = Chủ nhật', () => {
  assert.equal(vnWeekday('2026-12-06'), 0);
});

test('đọc ngày giờ in trên ảnh Timemark', () => {
  assert.equal(parseVnDate('17/11/2026'), '2026-11-17');
  assert.equal(parseHHmm('18:15'), '18:15');
  assert.equal(isHHmm('24:00'), false);
  assert.equal(isHHmm('23:59'), true);
});
