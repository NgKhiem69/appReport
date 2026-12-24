// Danh sách loại bánh và món trong tủ lạnh. Chỉ quản lý và quản trị thêm, sửa, ẩn
import { Router } from 'express';
import { q, tx } from '../../core/db.js';
import { requireManager } from '../../core/auth.js';
import { upload, saveJpeg, fileUrl, removeFile } from '../../core/images.js';
import { Refuse, bookBranch, ownRow, money, text, log } from '../../core/book.js';

const BOOKS = { cake: 'Sổ bánh', fridge: 'Sổ tủ lạnh' };
export const itemDto = ({ id, name, unit, price, photo, active }) => ({ id, name, unit, price, photo: fileUrl(photo), active: !!active });

function clean(b, book, branchId, id = 0) {
  const name = text(b.name, 60);
  if (!name) throw new Refuse('Nhập tên');
  if (q.get('SELECT 1 FROM daily_items WHERE branch_id = ? AND book = ? AND lower(name) = lower(?) AND id != ?', branchId, book, name, id)) throw new Refuse('Đã có tên này trong danh sách, có thể đang ẩn');
  return [name, text(b.unit, 20) || 'cái', book === 'cake' ? money(b.price || 0, { zero: true }) : 0];
}
/** Lưu ảnh gửi kèm (nếu có). Ảnh chỉ hiện nhỏ nên 640px là đủ */
const savePhoto = (req) => (req.file ? saveJpeg(req.file.buffer, 'daily', 640) : null);

const r = Router();
r.use(requireManager);

r.get('/', (req, res) => {
  const rows = q.all('SELECT * FROM daily_items WHERE branch_id = ? ORDER BY active DESC, id', bookBranch(req));
  res.json({ cake: rows.filter((i) => i.book === 'cake').map(itemDto), fridge: rows.filter((i) => i.book === 'fridge').map(itemDto) });
});

r.post('/', upload.single('photo'), async (req, res) => {
  const branchId = bookBranch(req);
  const { book } = req.body || {};
  if (!Object.hasOwn(BOOKS, book)) throw new Refuse('Chọn sổ');
  const vals = clean(req.body, book, branchId);
  const photo = await savePhoto(req);
  tx(() => {
    q.run('INSERT INTO daily_items (name, unit, price, photo, book, branch_id) VALUES (?, ?, ?, ?, ?, ?)', ...vals, photo, book, branchId);
    log(req.user, branchId, BOOKS[book], `thêm ${vals[0]}`);
  });
  res.json({ ok: true });
});

r.put('/:id', upload.single('photo'), async (req, res) => {
  const branchId = bookBranch(req);
  const old = ownRow('daily_items', req.params.id, branchId);
  const vals = clean(req.body || {}, old.book, branchId, old.id);
  const photo = (await savePhoto(req)) || old.photo;
  tx(() => {
    q.run('UPDATE daily_items SET name = ?, unit = ?, price = ?, photo = ? WHERE id = ?', ...vals, photo, old.id);
    log(req.user, branchId, BOOKS[old.book], `sửa ${vals[0]}`);
  });
  if (photo !== old.photo) removeFile(old.photo);
  res.json({ ok: true });
});

// Ẩn thì nhân viên không thấy nữa, số đã ghi các ngày trước vẫn còn
r.put('/:id/active', (req, res) => {
  const branchId = bookBranch(req);
  const i = ownRow('daily_items', req.params.id, branchId);
  const on = !!req.body?.active;
  tx(() => {
    q.run('UPDATE daily_items SET active = ? WHERE id = ?', on ? 1 : 0, i.id);
    log(req.user, branchId, BOOKS[i.book], `${on ? 'hiện lại' : 'ẩn'} ${i.name}`);
  });
  res.json({ ok: true });
});

export default r;
