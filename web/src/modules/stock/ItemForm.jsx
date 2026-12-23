// Thêm hoặc sửa 1 nguyên liệu. Thêm mới thì khai luôn số đang có và giá trị của nó
import { useState } from 'react';
import { api } from '../../core/api.js';
import { Field } from '../../core/Form.jsx';
import { FormSheet, QtyInput, MoneyInput, DayField, num } from '../../core/book.jsx';
import { t } from '../../core/lang/index.js';

const EMPTY = { name: '', unit: 'g', buy_unit: 'kg', per_buy: 1000, min_qty: '', expiry: '', supplier: '', qty: '', total: '' };

export default function ItemForm({ item, branchId, onClose, onDone }) {
  const [start] = useState(() => (item ? { ...EMPTY, ...item, expiry: item.expiry || '', supplier: item.supplier || '' } : EMPTY));
  const [v, setV] = useState(start);
  const set = (k) => (x) => setV({ ...v, [k]: x?.target ? x.target.value : x });
  const unit = v.unit.trim() || t('đơn vị');
  const same = v.buy_unit.trim() === v.unit.trim();
  const save = () => api('/stock/ingredients' + (item ? '/' + item.id : ''), { method: item ? 'PUT' : 'POST', body: { ...v, branch_id: branchId } });
  return (
    <FormSheet title={item ? t('Sửa nguyên liệu') : t('Thêm nguyên liệu')} dirty={v !== start} onClose={onClose} onDone={onDone} onSave={save}>
      <Field label={t('Tên')}><input value={v.name} required maxLength={80} placeholder={t('vd Cà phê hạt')} onChange={set('name')} /></Field>
      <div className="two">
        <Field label={t('Đơn vị khi đếm')} hint={t('vd g, ml, cái')}><input value={v.unit} required maxLength={20} onChange={set('unit')} /></Field>
        <Field label={t('Đơn vị khi mua')} hint={t('vd kg, hộp, thùng')}><input value={v.buy_unit} maxLength={20} onChange={set('buy_unit')} /></Field>
      </div>
      {!same && v.buy_unit.trim() && <Field label={t`1 ${v.buy_unit} bằng bao nhiêu ${unit}`}><QtyInput value={v.per_buy} required onChange={set('per_buy')} /></Field>}
      {!item && (
        <>
          <Field label={t`Hiện đang còn (${unit})`} hint={t('Để trống nếu chưa có')}><QtyInput value={v.qty} onChange={set('qty')} /></Field>
          {Number(v.qty) > 0 && <Field label={t('Số hàng đó giá bao nhiêu (đ)')} hint={v.total ? t`${num(v.total / v.qty)}đ mỗi ${unit}` : t('Tổng tiền đã mua số hàng đang còn')}><MoneyInput value={v.total} onChange={set('total')} /></Field>}
        </>
      )}
      <Field label={t`Báo sắp hết khi còn (${unit})`}><QtyInput value={v.min_qty} onChange={set('min_qty')} /></Field>
      <DayField label={t('Hạn dùng (nếu có)')} value={v.expiry} onChange={set('expiry')} max={undefined} />
      <Field label={t('Nhà cung cấp (nếu có)')}><input value={v.supplier} maxLength={80} onChange={set('supplier')} /></Field>
    </FormSheet>
  );
}
