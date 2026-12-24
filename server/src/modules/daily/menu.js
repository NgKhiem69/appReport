// Thêm sẵn 12 loại bánh theo menu DOLY cho 1 chi nhánh. Ảnh tải thẳng từ trang menu về uploads/, không nằm trong mã nguồn
import { q } from '../../core/db.js';
import { saveJpeg } from '../../core/images.js';

const PHOTO_URL = 'https://doly.oriko.space/assets/menu/';
const CAKES = [
  ['Bánh croissant', 28000, '049'],
  ['Bánh croissant socola', 45000, '050'],
  ['Croissant cream chocolate', 45000, '074'],
  ['Bánh ngàn lớp socola', 40000, '051'],
  ['Bánh quế nho', 30000, '052'],
  ['Bánh tart trứng', 25000, '053'],
  ['Bánh mì bagel butter', 40000, '054'],
  ['Bánh mì bagel cream cheese', 50000, '055'],
  ['Bánh mì bagel kẹp trứng', 49000, '075'],
  ['Bánh sandwich kẹp trứng', 40000, '076'],
  ['Bánh pizza mini', 70000, '056'],
  ['Bánh mì nguyên cám', 45000, '073'],
];

async function loadPhoto(code) {
  const res = await fetch(`${PHOTO_URL}DLY-${code}.webp`, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return Buffer.from(await res.arrayBuffer());
}

/** Chạy lại không bị trùng: loại đã có tên trong sổ thì giữ nguyên, chỉ tải bù ảnh nếu đang thiếu. Trả về { added, photos, noPhoto } */
export async function addMenuCakes(branchId, load = loadPhoto) {
  const done = { added: [], photos: 0, noPhoto: [] };
  for (const [name, price, code] of CAKES) {
    const old = q.get("SELECT id, photo FROM daily_items WHERE branch_id = ? AND book = 'cake' AND lower(name) = lower(?)", branchId, name);
    if (old?.photo) continue;
    const photo = await load(code).then((buf) => saveJpeg(buf, 'daily', 640)).catch(() => null);
    if (photo) done.photos++;
    else done.noPhoto.push(name);
    if (old) q.run('UPDATE daily_items SET photo = ? WHERE id = ?', photo, old.id);
    else {
      q.run("INSERT INTO daily_items (branch_id, book, name, unit, price, photo) VALUES (?, 'cake', ?, 'cái', ?, ?)", branchId, name, price, photo);
      done.added.push(name);
    }
  }
  return done;
}
