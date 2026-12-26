// Món và công thức. Giá vốn tự đổi khi giá nguyên liệu đổi
import { useState } from 'react';
import { api } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { Field, useSave } from '../../core/Form.jsx';
import { useLoad, vnd, num, Loading, Empty, FormSheet, QtyInput, MoneyInput } from '../../core/book.jsx';
import { t } from '../../core/lang/index.js';

export default function Dishes({ branchId, stock }) {
  const { data, err, reload } = useLoad('/stock/dishes?branch_id=' + branchId);
  const [open, setOpen] = useState(null); // món đang sửa, {} = món mới
  const [group, setGroup] = useState(null); // nhóm đang lọc, null = tất cả
  if (!data) return <Loading err={err} />;
  const groups = [...new Set(data.dishes.map((d) => d.category))].sort((a, b) => !a - !b); // món chưa phân loại đứng cuối
  const picked = groups.includes(group) ? group : null; // nhóm vừa hết món thì quay về Tất cả
  const inGroup = (g) => (g === null ? groups.flatMap(inGroup) : data.dishes.filter((d) => d.category === g));
  return (
    <>
      <div className="book-top"><button className="btn primary" onClick={() => setOpen({})}><Icon name="plus-lg" /> {t('Thêm món')}</button></div>
      {!data.dishes.length && <Empty icon="cup-hot">{t('Chưa có món nào. Mỗi món ghi giá bán và công thức, khi bán kho sẽ tự trừ nguyên liệu.')}</Empty>}
      {groups.length > 1 && (
        <div className="days filter-row">
          {[null, ...groups].map((g) => (
            <button key={g ?? 'all'} type="button" className={'chip' + (picked === g ? ' on' : '')} aria-pressed={picked === g} onClick={() => setGroup(g)}>
              {g === null ? t('Tất cả') : g || t('Chưa phân loại')} ({inGroup(g).length})
            </button>
          ))}
        </div>
      )}
      <div className="dish-grid">{inGroup(picked).map((d) => <DishCard key={d.id} dish={d} onEdit={() => setOpen(d)} />)}</div>
      {open && <DishForm dish={open.id ? open : null} groups={groups} items={stock.ingredients} branchId={branchId} onClose={() => setOpen(null)} onDone={() => { setOpen(null); reload(); }} />}
    </>
  );
}

/** Thẻ 1 món: giá bán, giá vốn, lãi và công thức. Máy chủ chỉ gửi lãi (profit) cho quản trị nên quản lý chỉ thấy giá vốn */
function DishCard({ dish: d, onEdit }) {
  const tone = d.profit < 0 ? 'text-red' : 'text-green';
  return (
    <article className="card dish">
      <div className="dish-top"><span className="dish-tag">{d.category || t('Chưa phân loại')}</span><b>{vnd(d.price)}</b></div>
      <h3>{d.name}</h3>
      <div className="dish-nums">
        <span><small>{t('Giá vốn')}</small><b>{vnd(d.cost)}</b></span>
        {d.profit !== undefined && (
          <>
            <span><small>{t('Lợi nhuận')}</small><b className={tone}>{vnd(d.profit)}</b></span>
            <span><small>{t('Biên LN')}</small><b className={tone}>{num(d.price ? (d.profit / d.price) * 100 : 0, 1)}%</b></span>
          </>
        )}
      </div>
      <div className="dish-recipe">
        <b>{t('Công thức')}</b>
        {d.recipe.map((r) => <div key={r.ingredient_id}><span>{r.name}</span><span>{num(r.qty)} {r.unit}</span></div>)}
        {!d.recipe.length && <div className="extra">{t('Chưa có công thức')}</div>}
        {d.extra_cost > 0 && <div className="extra"><span>{t('Bao bì phụ thêm')}</span><span>{vnd(d.extra_cost)}</span></div>}
      </div>
      <button className="btn" onClick={onEdit}>{t('Sửa món và công thức')}</button>
    </article>
  );
}

function DishForm({ dish, groups, items, branchId, onClose, onDone }) {
  const [start] = useState(() => dish || { name: '', category: '', price: '', extra_cost: '', recipe: [] });
  const [v, setV] = useState(start);
  const del = useSave();
  const setRow = (n, change) => setV({ ...v, recipe: v.recipe.map((r, i) => (i === n ? { ...r, ...change } : r)) });
  const free = items.filter((i) => !v.recipe.some((r) => r.ingredient_id === i.id));
  const cost = v.recipe.reduce((s, r) => s + Number(r.qty || 0) * (items.find((i) => i.id === r.ingredient_id)?.avg_cost || 0), 0) + Number(v.extra_cost || 0);
  const save = () => api('/stock/dishes' + (dish ? '/' + dish.id : ''), { method: dish ? 'PUT' : 'POST', body: { ...v, branch_id: branchId } });
  const remove = async () => {
    if (!confirm(t`Xóa món ${dish.name}? Đơn đã bán vẫn được giữ.`)) return;
    if (await del.run(() => api(`/stock/dishes/${dish.id}?branch_id=${branchId}`, { method: 'DELETE' }))) onDone();
  };
  return (
    <FormSheet
      title={dish ? t('Sửa món') : t('Thêm món')} dirty={v !== start} onClose={onClose} onDone={onDone} onSave={save}
      foot={dish && <div className="sheet-danger">{del.err && <div className="error">{del.err}</div>}<button className="btn danger" disabled={del.busy} onClick={remove}><Icon name="trash" /> {t('Xóa món')}</button></div>}
    >
      <Field label={t('Tên món')}><input value={v.name} required maxLength={80} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
      <Field label={t('Nhóm')}><input value={v.category} maxLength={40} list="dish-groups" placeholder={t('vd Cà phê, Trà, Bánh')} onChange={(e) => setV({ ...v, category: e.target.value })} /></Field>
      <datalist id="dish-groups">{groups.filter(Boolean).map((g) => <option key={g} value={g} />)}</datalist>
      <Field label={t('Giá bán (đ)')}><MoneyInput value={v.price} required onChange={(price) => setV({ ...v, price })} /></Field>
      <div className="field">
        {t('Công thức cho 1 phần')}
        <div className="pick-rows">
          {v.recipe.map((r, n) => {
            const i = items.find((x) => x.id === r.ingredient_id);
            return (
              <div key={r.ingredient_id} className="pick-row">
                <select aria-label={t('Nguyên liệu')} value={r.ingredient_id} onChange={(e) => setRow(n, { ingredient_id: Number(e.target.value) })}>
                  {[i, ...free].filter(Boolean).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
                <QtyInput aria-label={t`Lượng ${i?.name}`} required value={r.qty} onChange={(qty) => setRow(n, { qty })} />
                <span>{i?.unit}</span>
                <button type="button" className="icon-btn" aria-label={t`Bỏ ${i?.name}`} onClick={() => setV({ ...v, recipe: v.recipe.filter((_, k) => k !== n) })}><Icon name="x-lg" /></button>
              </div>
            );
          })}
          {free.length > 0 && <button type="button" className="btn" onClick={() => setV({ ...v, recipe: [...v.recipe, { ingredient_id: free[0].id, qty: '' }] })}><Icon name="plus-lg" /> {t('Thêm nguyên liệu')}</button>}
          {!items.length && <p className="muted">{t('Chưa có nguyên liệu. Thêm ở mục Nguyên liệu trước.')}</p>}
        </div>
      </div>
      <Field label={t('Bao bì phụ thêm mỗi phần (đ)')} hint={t('vd ly, nắp, hộp nếu không theo dõi trong kho')}><MoneyInput value={v.extra_cost} onChange={(extra_cost) => setV({ ...v, extra_cost })} /></Field>
      <div className="notice">{t`Giá vốn 1 phần: ${vnd(cost)}`}</div>
    </FormSheet>
  );
}
