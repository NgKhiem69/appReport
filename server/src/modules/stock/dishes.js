// Món và công thức: giá vốn 1 phần = nguyên liệu × giá vốn hiện tại + chi phí thêm
import { Router } from 'express';
import { q, tx } from '../../core/db.js';
import { isAdmin, requireManager } from '../../core/auth.js';
import { Refuse, bookBranch, ownRow, money, amountOf, text, log } from '../../core/book.js';

const r = Router();
r.use(requireManager);

export function dishesOf(branchId) {
  const parts = q.all(
    `SELECT d.dish_id, d.ingredient_id, d.qty, i.name, i.unit, i.avg_cost FROM dish_ingredients d
     JOIN ingredients i ON i.id = d.ingredient_id JOIN dishes x ON x.id = d.dish_id WHERE x.branch_id = ? ORDER BY i.name`,
    branchId,
  );
  return q.all('SELECT id, name, category, price, extra_cost FROM dishes WHERE branch_id = ? AND active = 1 ORDER BY category, name', branchId).map((d) => {
    const recipe = parts.filter((p) => p.dish_id === d.id);
    const cost = Math.round(recipe.reduce((sum, p) => sum + p.qty * p.avg_cost, 0) + d.extra_cost);
    return { ...d, cost, recipe: recipe.map((p) => ({ ingredient_id: p.ingredient_id, name: p.name, unit: p.unit, qty: p.qty })) };
  });
}

// Lãi mỗi món chỉ quản trị thấy (profit), quản lý chỉ thấy giá bán và giá vốn
r.get('/dishes', (req, res) => {
  const list = dishesOf(bookBranch(req));
  res.json({ dishes: isAdmin(req.user) ? list.map((d) => ({ ...d, profit: d.price - d.cost })) : list });
});

function cleanDish(b, branchId, id = 0) {
  const name = text(b.name, 80);
  if (!name) throw new Refuse('Nhập tên món');
  if (q.get('SELECT 1 FROM dishes WHERE branch_id = ? AND active = 1 AND lower(name) = lower(?) AND id != ?', branchId, name, id)) throw new Refuse('Đã có món tên này');
  const recipe = new Map();
  for (const p of Array.isArray(b.recipe) ? b.recipe : []) {
    const ing = ownRow('ingredients', p.ingredient_id, branchId);
    if (recipe.has(ing.id)) throw new Refuse(`${ing.name} bị ghi 2 lần trong công thức`);
    recipe.set(ing.id, amountOf(p.qty));
  }
  return { name, category: text(b.category, 40), price: money(b.price), extra: money(b.extra_cost || 0, { zero: true }), recipe };
}
function saveRecipe(dishId, recipe) {
  q.run('DELETE FROM dish_ingredients WHERE dish_id = ?', dishId);
  for (const [ing, qty] of recipe) q.run('INSERT INTO dish_ingredients (dish_id, ingredient_id, qty) VALUES (?, ?, ?)', dishId, ing, qty);
}

r.post('/dishes', (req, res) => {
  const branchId = bookBranch(req);
  const d = cleanDish(req.body || {}, branchId);
  tx(() => {
    const ins = q.run('INSERT INTO dishes (branch_id, name, category, price, extra_cost) VALUES (?, ?, ?, ?, ?)', branchId, d.name, d.category, d.price, d.extra);
    saveRecipe(Number(ins.lastInsertRowid), d.recipe);
    log(req.user, branchId, 'Thêm món', d.name);
  });
  res.json({ ok: true });
});
r.put('/dishes/:id', (req, res) => {
  const branchId = bookBranch(req);
  const old = ownRow('dishes', req.params.id, branchId);
  const d = cleanDish(req.body || {}, branchId, old.id);
  tx(() => {
    q.run('UPDATE dishes SET name = ?, category = ?, price = ?, extra_cost = ? WHERE id = ?', d.name, d.category, d.price, d.extra, old.id);
    saveRecipe(old.id, d.recipe);
    log(req.user, branchId, 'Sửa món', d.name);
  });
  res.json({ ok: true });
});
r.delete('/dishes/:id', (req, res) => {
  const branchId = bookBranch(req);
  const d = ownRow('dishes', req.params.id, branchId);
  tx(() => {
    q.run('UPDATE dishes SET active = 0 WHERE id = ?', d.id); // giữ lại để báo cáo cũ còn tên món
    q.run('DELETE FROM dish_ingredients WHERE dish_id = ?', d.id);
    log(req.user, branchId, 'Xóa món', d.name);
  });
  res.json({ ok: true });
});

export default r;
