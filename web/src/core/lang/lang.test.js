// Kiểm tra bản dịch: chữ nào trên web cũng có tiếng Anh, câu lỗi nào của máy chủ cũng dịch được. Chạy: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from '@babel/parser';

// Giả lập trình duyệt đang chọn tiếng Anh, vì prefs.js đọc localStorage ngay khi nạp
globalThis.localStorage = { getItem: () => '{"lang":"en"}', setItem() {} };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
const { t, ts } = await import('./index.js');

const VI = /[À-ỹĐđ]/;
const SRC = path.resolve(import.meta.dirname, '../..');
const SERVER = path.resolve(SRC, '../../server/src');

const listFiles = (dir) =>
  fs.readdirSync(dir, { recursive: true }).filter((f) => /\.jsx?$/.test(f) && !f.includes('.test.')).map((f) => path.join(dir, f));

/** Đi qua mọi nút của cây cú pháp */
function walk(node, visit) {
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const v of Object.values(node)) (Array.isArray(v) ? v : [v]).forEach((x) => x && typeof x === 'object' && walk(x, visit));
}
const eachNode = (file, visit) => walk(parse(fs.readFileSync(file, 'utf8'), { sourceType: 'module', plugins: ['jsx'] }).program, visit);
const joined = (tpl) => tpl.quasis.map((q) => q.value.cooked).join('{}');

test('mọi câu gọi t(…) trên web đều có tiếng Anh', () => {
  const missing = new Set();
  for (const file of listFiles(SRC)) {
    if (file.includes(path.join('core', 'lang'))) continue;
    eachNode(file, (n) => {
      let key;
      if (n.type === 'CallExpression' && n.callee.name === 't' && n.arguments[0]?.type === 'StringLiteral') key = n.arguments[0].value;
      if (n.type === 'TaggedTemplateExpression' && n.tag.name === 't') key = joined(n.quasi);
      if (key && VI.test(key) && t(key) === key.replaceAll('{}', '')) missing.add(`${path.basename(file)}: ${key}`);
    });
  }
  assert.deepEqual([...missing], []);
});

test('mọi câu lỗi của máy chủ đều dịch được', () => {
  const missing = new Set();
  const check = (n) => {
    const text = n?.type === 'StringLiteral' ? n.value : n?.type === 'TemplateLiteral' ? joined(n).replaceAll('{}', '7') : null;
    if (text && VI.test(text) && VI.test(ts(text))) missing.add(text);
  };
  const files = [path.join(SERVER, 'core'), path.join(SERVER, 'modules')].flatMap(listFiles);
  for (const file of files) {
    eachNode(file, (n) => {
      if (n.type === 'ObjectProperty' && n.key.name === 'error') check(n.value);
      if (n.type === 'NewExpression' && ['Error', 'Refuse'].includes(n.callee.name)) check(n.arguments[0]);
      if (n.type === 'CallExpression' && n.callee.name === 'bad') check(n.arguments[1]);
    });
  }
  assert.deepEqual([...missing], []);
});

test('thông báo ở chuông', () => {
  assert.equal(ts('Pha chế đầu ca 18h00-24h00 · Chi nhánh 1'), 'Barista, start of shift 18h00-24h00 · Chi nhánh 1');
  assert.equal(ts('Muộn · AI: ngoài giờ, ảnh trùng · Checklist thiếu 2/9 · 11:45 14/12 · Nam'), 'Late · AI: outside the slot time, duplicate photo · Checklist: 2 of 9 not done · 11:45 14/12 · Nam');
});

test('số ít, số nhiều và câu chưa có bản dịch', () => {
  assert.equal(t`Còn ${1} ảnh`, '1 photo left');
  assert.equal(t`Còn ${3} ảnh`, '3 photos left');
  assert.equal(t('Câu chưa dịch'), 'Câu chưa dịch');
  assert.equal(ts('Ghi chú tự do của nhân viên'), 'Ghi chú tự do của nhân viên');
});
