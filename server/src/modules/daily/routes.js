// Sổ bánh và Sổ tủ lạnh: nhân viên ghi số trong ngày, quản lý xem và sửa ngày cũ.
// Mỗi con số là 1 dòng daily_counts (món, ngày, bước), kèm tên người ghi và giờ ghi
import { Router } from 'express';
import { q, tx } from '../../core/db.js';
import { auth, isManager, requireManager } from '../../core/auth.js';
import { Refuse, bookBranch, pastDay, amountOf, log, nowIso, num } from '../../core/book.js';
import { vnDateStr } from '../../core/time.js';
import items, { itemDto } from './items.js';

const STEPS = { cake: ['am', 'pm', 'left'], fridge: ['count'] };
const STEP_VI = { am: 'sáng lấy ra', pm: 'tối lấy thêm', left: 'còn lại', count: 'đếm được' };

const r = Router();
r.use(auth);
r.use('/items', items);

const dayBefore = (day) => new Date(new Date(day).getTime() - 86400000).toISOString().slice(0, 10);
const closingOf = (branchId, date) => q.get('SELECT user_name AS name, at FROM cake_closings WHERE branch_id = ? AND date = ?', branchId, date) || null;

/** Các món của 1 ngày kèm số đã ghi: { ...món, am: { qty, name, at }, … }. Món đã ẩn chỉ hiện ở ngày từng có số */
function dayItems(book, branchId, date) {
  const rows = q.all(
    `SELECT * FROM daily_items i WHERE branch_id = ? AND book = ?
     AND (active = 1 OR EXISTS (SELECT 1 FROM daily_counts c WHERE c.item_id = i.id AND c.date = ?)) ORDER BY id`, branchId, book, date).map(itemDto);
  const byId = new Map(rows.map((i) => [i.id, i]));
  for (const c of q.all('SELECT c.* FROM daily_counts c JOIN daily_items i ON i.id = c.item_id WHERE i.branch_id = ? AND i.book = ? AND c.date = ?', branchId, book, date)) {
    byId.get(c.item_id)[c.step] = { qty: c.qty, name: c.user_name, at: c.at };
  }
  return rows;
}

/** Nhân viên chỉ ghi hôm nay và khi sổ bánh chưa chốt. Quản lý ghi được mọi ngày đã qua */
function writable(req, book, branchId) {
  const date = pastDay(req.body?.date);
  if (isManager(req.user)) return date;
  if (date !== vnDateStr()) throw new Refuse('Đã sang ngày mới. Tải lại trang rồi ghi tiếp');
  if (book === 'cake' && closingOf(branchId, date)) throw new Refuse('Sổ bánh hôm nay đã chốt. Cần sửa thì báo quản lý');
  return date;
}

/**
 * Lưu các ô vừa sửa: rows = [{ item_id, step, qty, was }].
 * was = số người ghi đang nhìn thấy (null là chưa có). Khác số trong máy tức là người khác vừa ghi, phải xem lại, không đè lên
 */
function saveRows(req, book, branchId, date) {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
  const now = nowIso();
  const list = dayItems(book, branchId, date);
  const changed = [];
  for (const row of rows) {
    const item = list.find((i) => i.id === row?.item_id);
    if (!item) throw new Refuse('Danh sách vừa thay đổi. Tải lại trang');
    if (!STEPS[book].includes(row.step)) throw new Refuse('Dữ liệu không hợp lệ');
    const qty = amountOf(row.qty, { zero: true, max: 9999 });
    if (book === 'cake' && !Number.isInteger(qty)) throw new Refuse('Số bánh phải là số nguyên');
    const old = item[row.step];
    if ((row.was ?? null) !== (old?.qty ?? null)) throw new Refuse(`${old?.name || 'Có người'} vừa ghi ${item.name}: ${old ? num(old.qty) : 'trống'}. Xem lại rồi lưu`);
    q.run(
      `INSERT INTO daily_counts (item_id, date, step, qty, user_id, user_name, at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (item_id, date, step) DO UPDATE SET qty = excluded.qty, user_id = excluded.user_id, user_name = excluded.user_name, at = excluded.at`,
      item.id, date, row.step, qty, req.user.id, req.user.name, now,
    );
    item[row.step] = { qty };
    changed.push(`${item.name} ${STEP_VI[row.step]} ${num(qty)}`);
  }
  if (book === 'cake') {
    for (const i of list) {
      const taken = (i.am?.qty || 0) + (i.pm?.qty || 0);
      if (i.left && i.left.qty > taken) throw new Refuse(`${i.name}: còn ${num(i.left.qty)} nhưng chỉ lấy ra ${num(taken)}. Kiểm tra lại`);
    }
  }
  // Sửa ngày cũ hoặc sổ đã chốt thì để lại dấu vết
  if (changed.length && (date !== vnDateStr() || (book === 'cake' && closingOf(branchId, date)))) {
    log(req.user, branchId, book === 'cake' ? 'Sổ bánh' : 'Sổ tủ lạnh', `${date.split('-').reverse().join('/')}: ${changed.join(', ')}`.slice(0, 300));
  }
  return list;
}

// ---------- Sổ bánh ----------
r.get('/cakes', (req, res) => {
  const branchId = bookBranch(req);
  const date = pastDay(req.query.date);
  const before = new Map(dayItems('cake', branchId, dayBefore(date)).map((i) => [i.id, i.left?.qty ?? null]));
  res.json({ date, closed: closingOf(branchId, date), items: dayItems('cake', branchId, date).map((i) => ({ ...i, before: before.get(i.id) ?? null })) });
});
r.put('/cakes', (req, res) => {
  const branchId = bookBranch(req);
  const date = writable(req, 'cake', branchId);
  tx(() => saveRows(req, 'cake', branchId, date));
  res.json({ ok: true });
});
// Chốt sổ cuối ca tối: loại nào đã lấy ra cũng phải có số còn lại
r.post('/cakes/close', (req, res) => {
  const branchId = bookBranch(req);
  const date = writable(req, 'cake', branchId);
  tx(() => {
    const taken = saveRows(req, 'cake', branchId, date).filter((i) => (i.am?.qty || 0) + (i.pm?.qty || 0) > 0);
    if (!taken.length) throw new Refuse('Chưa ghi loại bánh nào lấy ra');
    const missing = taken.filter((i) => !i.left);
    if (missing.length) throw new Refuse(`Chưa ghi số còn lại: ${missing.map((i) => i.name).join(', ')}`);
    q.run('INSERT OR IGNORE INTO cake_closings (branch_id, date, user_id, user_name, at) VALUES (?, ?, ?, ?, ?)', branchId, date, req.user.id, req.user.name, nowIso());
  });
  res.json({ ok: true });
});
r.delete('/cakes/close', requireManager, (req, res) => {
  const branchId = bookBranch(req);
  const date = pastDay(req.query.date);
  tx(() => {
    if (q.run('DELETE FROM cake_closings WHERE branch_id = ? AND date = ?', branchId, date).changes) log(req.user, branchId, 'Sổ bánh', `mở lại sổ ngày ${date.split('-').reverse().join('/')}`);
  });
  res.json({ ok: true });
});

// ---------- Sổ tủ lạnh ----------
r.get('/fridge', (req, res) => {
  const branchId = bookBranch(req);
  const date = pastDay(req.query.date);
  const last = (id) => q.get('SELECT qty, date FROM daily_counts WHERE item_id = ? AND date < ? ORDER BY date DESC LIMIT 1', id, date) || null;
  res.json({ date, items: dayItems('fridge', branchId, date).map((i) => ({ ...i, last: last(i.id) })) });
});
r.put('/fridge', (req, res) => {
  const branchId = bookBranch(req);
  const date = writable(req, 'fridge', branchId);
  tx(() => saveRows(req, 'fridge', branchId, date));
  res.json({ ok: true });
});

export default r;
