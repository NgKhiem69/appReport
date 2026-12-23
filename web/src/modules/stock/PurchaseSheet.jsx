// Nhập hàng: cộng vào kho, trừ quỹ hoặc ghi nợ nhà cung cấp, giá vốn tự tính lại
import { useState } from 'react';
import { api, todayVN } from '../../core/api.js';
import { Field, Picks } from '../../core/Form.jsx';
import { FormSheet, QtyInput, MoneyInput, FundField, DayField, num } from '../../core/book.jsx';
import { t } from '../../core/lang/index.js';

export default function PurchaseSheet({ item, stock, branchId, onClose, onDone }) {
  const list = stock.ingredients;
  const first = item || list[0];
  const [v, setV] = useState({ ingredient_id: first.id, qty: '', total: '', pay: 'fund', fund_id: stock.funds[0].id, supplier: first.supplier || '', due: '', expiry: '', date: todayVN() });
  const set = (k) => (x) => setV({ ...v, [k]: x?.target ? x.target.value : x });
  const i = list.find((x) => x.id === v.ingredient_id);
  const added = Number(v.qty) * i.per_buy;
  const suppliers = [...new Set(list.map((x) => x.supplier).filter(Boolean))];
  return (
    <FormSheet
      title={t('Nhập hàng')} dirty={!!(v.qty || v.total)} onClose={onClose} onDone={onDone}
      onSave={() => api('/stock/purchases', { method: 'POST', body: { ...v, debt: v.pay === 'debt', branch_id: branchId } })}
    >
      <Field label={t('Nguyên liệu')}>
        <select value={v.ingredient_id} onChange={(e) => { const n = list.find((x) => x.id === Number(e.target.value)); setV({ ...v, ingredient_id: n.id, supplier: n.supplier || v.supplier }); }}>
          {list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </Field>
      <div className="two">
        <Field label={t`Số lượng (${i.buy_unit})`} hint={added > 0 && `= ${num(added)} ${i.unit}`}><QtyInput value={v.qty} required onChange={set('qty')} /></Field>
        <Field label={t('Tổng tiền (đ)')} hint={added > 0 && v.total > 0 && `${num(v.total / added)}đ / ${i.unit}`}><MoneyInput value={v.total} required onChange={set('total')} /></Field>
      </div>
      <Picks label={t('Thanh toán')} options={[['fund', t('Trả ngay')], ['debt', t('Ghi nợ')]]} value={v.pay} onPick={set('pay')} />
      {v.pay === 'fund' ? <FundField label={t('Trả bằng')} funds={stock.funds} value={v.fund_id} onChange={set('fund_id')} /> : <DayField label={t('Hạn trả (nếu có)')} value={v.due} onChange={set('due')} max={undefined} />}
      <Field label={v.pay === 'debt' ? t('Nhà cung cấp') : t('Nhà cung cấp (nếu có)')}>
        <input value={v.supplier} maxLength={80} required={v.pay === 'debt'} list="suppliers" onChange={set('supplier')} />
      </Field>
      <datalist id="suppliers">{suppliers.map((s) => <option key={s} value={s} />)}</datalist>
      <DayField label={t('Hạn dùng (nếu có)')} value={v.expiry} onChange={set('expiry')} max={undefined} />
      <DayField label={t('Ngày nhập')} value={v.date} onChange={set('date')} />
    </FormSheet>
  );
}
