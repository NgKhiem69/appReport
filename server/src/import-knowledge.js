// Nạp kiến thức cho trợ lý AI từ file JSON (giống mục "Kiến thức" quản lý soạn ở trang Trợ lý AI).
//   npm run import:knowledge -- <file.json>                      dùng chung cho mọi chi nhánh
//   npm run import:knowledge -- <file.json> --branch "Moonlight"  chỉ cho 1 chi nhánh
// File JSON: [{ "title": "...", "content": "..." }, ...]
// Chạy lại nhiều lần được: mục cùng tiêu đề (cùng phạm vi) sẽ được cập nhật, không tạo trùng.
import fs from 'node:fs';
import { q, tx } from './core/db.js';

const args = process.argv.slice(2);
const bi = args.indexOf('--branch');
const branchName = bi >= 0 ? args[bi + 1] : null;
const file = args.find((a, i) => !a.startsWith('--') && (bi < 0 || i !== bi + 1));
if (!file) {
  console.error('Cách dùng: npm run import:knowledge -- <file.json> [--branch "Tên chi nhánh"]');
  process.exit(1);
}

let branchId = null;
if (branchName) {
  const b = q.get('SELECT id FROM branches WHERE name = ?', branchName);
  if (!b) {
    console.error(`Không có chi nhánh "${branchName}"`);
    process.exit(1);
  }
  branchId = b.id;
}

const items = JSON.parse(fs.readFileSync(file, 'utf8'));
if (!Array.isArray(items)) throw new Error('File phải là mảng [{ title, content }]');
const clean = items.map((x, i) => {
  const title = String(x.title || '').trim();
  const content = String(x.content || '').trim();
  if (!title || !content) throw new Error(`Mục ${i + 1} thiếu title hoặc content`);
  if (title.length > 120) throw new Error(`Mục "${title}" có tiêu đề dài quá 120 ký tự`);
  if (content.length > 4000) throw new Error(`Mục "${title}" dài ${content.length} ký tự (tối đa 4000) – hãy tách nhỏ`);
  return { title, content };
});

let added = 0;
let updated = 0;
const now = new Date().toISOString();
tx(() => {
  for (const k of clean) {
    const old = q.get('SELECT id FROM ai_knowledge WHERE title = ? AND branch_id IS ?', k.title, branchId);
    if (old) {
      q.run('UPDATE ai_knowledge SET content = ?, updated_at = ? WHERE id = ?', k.content, now, old.id);
      updated++;
    } else {
      q.run('INSERT INTO ai_knowledge (branch_id, title, content, updated_by, updated_at) VALUES (?, ?, ?, NULL, ?)', branchId, k.title, k.content, now);
      added++;
    }
  }
});
const total = clean.reduce((s, k) => s + k.content.length, 0);
console.log(`Đã nạp ${clean.length} mục (${added} mới, ${updated} cập nhật, ~${Math.round(total / 1000)}k ký tự) cho ${branchName || 'mọi chi nhánh'}.`);
