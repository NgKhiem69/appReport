// API sổ tồn bar / sổ tồn quầy
//   GET  /api/stock/:book/sheet?date=&branch_id=   phiếu của ngày (tạo nếu chưa có)
//   GET  /api/stock/:book/history?from=&to=        lịch sử (quản lý)
//   GET  /api/stock/:book/items  POST …/items      danh mục món (quản lý sửa)
//   PUT  /api/stock/items/:id  DELETE …            sửa / tắt món
//   GET  /api/stock/sheets/:code                   mở phiếu theo mã (link Zalo, chuông)
//   PUT  /api/stock/sheets/:code                   lưu nháp
//   POST /api/stock/sheets/:code/check|submit|confirm
import { Router } from 'express';
import { q } from '../../core/db.js';
import { auth, isAdmin, isManager, canAccessBranch } from '../../core/auth.js';
import { vnDateStr } from '../../core/time.js';
import { BOOKS, activeItems, ensureStockItems } from './items.js';
import { ensureSheet, sheetDto, saveSheet, previewIssues, currentSheetDate } from './service.js';
import { submitSheet, confirmSheet, reopenSheet } from './workflow.js';

const r = Router();
r.use(auth);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const ymd = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null);

/** Ai được vào sổ: quản lý, hoặc vai trò phụ trách (bar: pha chế, quầy: thu ngân) */
const canUse = (u, book) => isManager(u) || u.roles.includes(BOOKS[book].role);

function pickBranch(req) {
  if (!isAdmin(req.user)) return req.user.branch_id;
  return Number(req.query.branch_id || req.body?.branch_id) || q.get('SELECT id FROM branches ORDER BY id LIMIT 1')?.id;
}

function bookParam(req, res) {
  const book = req.params.book;
  if (!BOOKS[book]) return bad(res, 'Không có sổ này', 404), null;
  if (!canUse(req.user, book)) return bad(res, `Chỉ ${book === 'bar' ? 'pha chế' : 'thu ngân'} hoặc quản lý`, 403), null;
  return book;
}

/** Nhân viên sửa được: phiếu nháp trong giờ nhập, hoặc trong hạn quản lý cho sửa. Quản lý: khi chưa xác nhận. */
function canEdit(user, s, now = new Date()) {
  if (isManager(user)) return s.status !== 'confirmed';
  if (s.status !== 'draft') return false;
  if (s.fix_deadline && now < new Date(s.fix_deadline)) return true;
  return now >= new Date(s.opens_at) && now <= new Date(s.closes_at);
}

function withPerms(user, s) {
  const dto = sheetDto(s);
  return {
    sheet: dto,
    can_edit: canEdit(user, s),
    can_confirm: isManager(user) && dto.status === 'submitted',
    can_reopen: isManager(user) && dto.status !== 'draft',
  };
}

// ---- Danh mục món ----
r.put('/items/:id', (req, res) => {
  if (!isManager(req.user)) return bad(res, 'Chỉ quản lý', 403);
  const it = q.get('SELECT * FROM stock_items WHERE id = ?', Number(req.params.id));
  if (!it || !canAccessBranch(req.user, it.branch_id)) return bad(res, 'Không có món này', 404);
  const b = req.body || {};
  const name = b.name === undefined ? it.name : String(b.name).trim().slice(0, 80);
  if (!name) return bad(res, 'Nhập tên món');
  q.run(
    'UPDATE stock_items SET name = ?, grp = ?, brand = ?, position = ? WHERE id = ?',
    name,
    b.grp === undefined ? it.grp : String(b.grp || '').trim().slice(0, 40) || null,
    b.brand === undefined ? it.brand : String(b.brand || '').trim().slice(0, 40) || null,
    b.position === undefined ? it.position : Number(b.position) || 0,
    it.id,
  );
  res.json({ item: q.get('SELECT * FROM stock_items WHERE id = ?', it.id) });
});

r.delete('/items/:id', (req, res) => {
  if (!isManager(req.user)) return bad(res, 'Chỉ quản lý', 403);
  const it = q.get('SELECT * FROM stock_items WHERE id = ?', Number(req.params.id));
  if (!it || !canAccessBranch(req.user, it.branch_id)) return bad(res, 'Không có món này', 404);
  q.run('UPDATE stock_items SET active = 0 WHERE id = ?', it.id);
  res.json({ ok: true });
});

r.get('/:book/items', (req, res) => {
  const book = bookParam(req, res);
  if (!book) return;
  const branchId = pickBranch(req);
  ensureStockItems(branchId, book);
  res.json({ items: activeItems(branchId, book) });
});

// Đổi tên nhóm (vd gõ nhầm "Sũa hạt" → "Sữa hạt"): áp dụng cho mọi món trong nhóm.
// Đổi sang tên nhóm đã có thì 2 nhóm gộp làm một.
r.put('/:book/groups', (req, res) => {
  const book = bookParam(req, res);
  if (!book) return;
  if (!isManager(req.user)) return bad(res, 'Chỉ quản lý', 403);
  const branchId = pickBranch(req);
  const from = String(req.body?.from ?? '').trim();
  const to = String(req.body?.to ?? '').trim().slice(0, 40);
  if (!to) return bad(res, 'Nhập tên nhóm mới');
  const n = q.run(
    "UPDATE stock_items SET grp = ? WHERE branch_id = ? AND book = ? AND active = 1 AND COALESCE(grp, 'Khác') = ?",
    to, branchId, book, from || 'Khác',
  ).changes;
  if (!n) return bad(res, 'Không có nhóm này', 404);
  res.json({ changed: n, items: activeItems(branchId, book) });
});

r.post('/:book/items', (req, res) => {
  const book = bookParam(req, res);
  if (!book) return;
  if (!isManager(req.user)) return bad(res, 'Chỉ quản lý', 403);
  const branchId = pickBranch(req);
  const name = String(req.body?.name || '').trim().slice(0, 80);
  if (!name) return bad(res, 'Nhập tên món');
  const grp = String(req.body?.grp || '').trim().slice(0, 40) || null;
  // Món mới đặt cuối nhóm
  const last = q.get(
    'SELECT MAX(position) AS p FROM stock_items WHERE branch_id = ? AND book = ? AND active = 1 AND (grp IS ? OR ? IS NULL)',
    branchId, book, grp, grp,
  ).p || 0;
  q.run('UPDATE stock_items SET position = position + 1 WHERE branch_id = ? AND book = ? AND position > ?', branchId, book, last);
  const ins = q.run(
    'INSERT INTO stock_items (branch_id, book, grp, name, brand, position) VALUES (?, ?, ?, ?, ?, ?)',
    branchId, book, grp, name, String(req.body?.brand || '').trim().slice(0, 40) || null, last + 1,
  );
  res.json({ item: q.get('SELECT * FROM stock_items WHERE id = ?', Number(ins.lastInsertRowid)) });
});

// ---- Phiếu ----
r.get('/:book/sheet', (req, res) => {
  const book = bookParam(req, res);
  if (!book) return;
  const date = ymd(req.query.date) || currentSheetDate();
  if (date > vnDateStr()) return bad(res, 'Chưa tới ngày này');
  const branchId = pickBranch(req);
  if (!branchId) return bad(res, 'Chưa có chi nhánh');
  res.json(withPerms(req.user, ensureSheet(branchId, book, date)));
});

r.get('/:book/history', (req, res) => {
  const book = bookParam(req, res);
  if (!book) return;
  if (!isManager(req.user)) return bad(res, 'Chỉ quản lý', 403);
  const to = ymd(req.query.to) || vnDateStr();
  const from = ymd(req.query.from) || vnDateStr(new Date(Date.now() - 13 * 86400000));
  const params = [book, from, to];
  let where = 's.book = ? AND s.date BETWEEN ? AND ?';
  if (!isAdmin(req.user)) {
    where += ' AND s.branch_id = ?';
    params.push(req.user.branch_id ?? -1);
  }
  const rows = q.all(
    `SELECT s.code, s.date, s.status, s.submitted_at, s.issues_json, s.edit_count, b.name AS branch_name, u.name AS user_name
     FROM stock_sheets s JOIN branches b ON b.id = s.branch_id LEFT JOIN users u ON u.id = s.user_id
     WHERE ${where} AND (s.status != 'draft' OR s.date < ?) ORDER BY s.date DESC, b.name`,
    ...params, vnDateStr(),
  );
  res.json({
    from, to,
    sheets: rows.map(({ issues_json, ...x }) => {
      const issues = JSON.parse(issues_json || '[]');
      return { ...x, errors: issues.filter((i) => i.level === 'error').length, warns: issues.filter((i) => i.level !== 'error').length };
    }),
  });
});

function load(req, res) {
  const s = q.get('SELECT * FROM stock_sheets WHERE code = ?', req.params.code);
  if (!s) return bad(res, 'Không tìm thấy phiếu', 404), null;
  if (!canUse(req.user, s.book)) return bad(res, 'Bạn không phụ trách sổ này', 403), null;
  if (!canAccessBranch(req.user, s.branch_id)) return bad(res, 'Bạn không thuộc chi nhánh này', 403), null;
  return s;
}

const fresh = (s) => q.get('SELECT * FROM stock_sheets WHERE id = ?', s.id);

r.get('/sheets/:code', (req, res) => {
  const s = load(req, res);
  if (s) res.json(withPerms(req.user, s));
});

r.put('/sheets/:code', (req, res) => {
  const s = load(req, res);
  if (!s) return;
  if (!canEdit(req.user, s)) return bad(res, 'Phiếu này không sửa được nữa (ngoài giờ nhập hoặc đã gửi)');
  try {
    saveSheet(s, req.user, req.body, { keepUser: isManager(req.user) });
    res.json(withPerms(req.user, fresh(s)));
  } catch (e) {
    bad(res, e.message);
  }
});

r.post('/sheets/:code/check', (req, res) => {
  const s = load(req, res);
  if (!s) return;
  try {
    res.json(previewIssues(s, req.body));
  } catch (e) {
    bad(res, e.message);
  }
});

// Gửi: có sai sót vẫn gửi được, quản lý sẽ nhận thông báo
r.post('/sheets/:code/submit', (req, res) => {
  const s = load(req, res);
  if (!s) return;
  if (!canEdit(req.user, s) || s.status !== 'draft') return bad(res, 'Phiếu này không gửi được nữa (ngoài giờ nhập hoặc đã gửi)');
  try {
    if (req.body?.lines) saveSheet(s, req.user, req.body, { keepUser: isManager(req.user) });
  } catch (e) {
    return bad(res, e.message);
  }
  const dto = sheetDto(fresh(s));
  if (!dto.lines.some((l) => l.closing != null)) return bad(res, 'Chưa ghi tồn cuối món nào');
  submitSheet(fresh(s), req.user);
  res.json(withPerms(req.user, fresh(s)));
});

r.post('/sheets/:code/confirm', (req, res) => {
  const s = load(req, res);
  if (!s) return;
  if (!isManager(req.user)) return bad(res, 'Chỉ quản lý', 403);
  const note = String(req.body?.note || '').trim().slice(0, 500) || null;
  if (req.body?.action === 'reopen') {
    if (s.status === 'draft') return bad(res, 'Phiếu này chưa gửi');
    if (!note) return bad(res, 'Ghi rõ nhân viên cần sửa gì');
    reopenSheet(s, req.user, note, req.body?.hours);
    return res.json(withPerms(req.user, fresh(s)));
  }
  if (s.status !== 'submitted') return bad(res, 'Chỉ xác nhận được phiếu đã gửi');
  if (JSON.parse(s.issues_json || '[]').some((i) => i.level === 'error') && !note) return bad(res, 'Phiếu có sai sót – ghi cách xử lý trước khi xác nhận');
  confirmSheet(s, req.user, note);
  res.json(withPerms(req.user, fresh(s)));
});

export default r;
