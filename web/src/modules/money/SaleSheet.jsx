// Ghi bán hàng: theo món (tự tính tiền, trừ kho) hoặc chỉ ghi tổng tiền
import { useState } from 'react';
import { api, todayVN } from '../../core/api.js';
import { Field, Picks } from '../../core/Form.jsx';
import { useLoad, vnd, FormSheet, MoneyInput, FundField, DayField } from '../../core/book.jsx';
import { t } from '../../core/lang/index.js';
import { CHANNELS } from './labels.js';

export default function SaleSheet({ branchId, funds, onClose, onDone }) {
  const { data } = useLoad('/stock/dishes?branch_id=' + branchId);
  const dishes = data?.dishes || [];
  const [picked, setPicked] = useState('');
  const [qty, setQty] = useState({});
  const [v, setV] = useState({ amount: '', channel: 'tai_cho', fund_id: funds[0].id, date: todayVN(), note: '' });
  const set = (k) => (x) => setV({ ...v, [k]: x?.target ? x.target.value : x });
  const mode = picked || (data && !dishes.length ? 'total' : 'dish');
  const items = dishes.filter((d) => Number(qty[d.id]) > 0).map((d) => ({ dish_id: d.id, qty: Number(qty[d.id]) }));
  const total = dishes.reduce((s, d) => s + d.price * Number(qty[d.id] || 0), 0);
  return (
    <FormSheet
      title={t('Ghi bán hàng')} dirty={!!(items.length || v.amount)} disabled={mode === 'dish' ? !items.length : !v.amount} onClose={onClose} onDone={onDone}
      saveLabel={mode === 'dish' && total ? t`Lưu ${vnd(total)}` : t('Lưu')}
      onSave={() => api('/money/sales', { method: 'POST', body: { ...v, branch_id: branchId, ...(mode === 'dish' ? { items } : {}) } })}
    >
      <Picks label={t('Cách ghi')} options={[['dish', t('Theo món'), t('tự trừ kho')], ['total', t('Chỉ tổng tiền'), t('không trừ kho')]]} value={mode} onPick={setPicked} />
      {mode === 'total' ? (
        <Field label={t('Tổng tiền bán (đ)')}><MoneyInput value={v.amount} required onChange={set('amount')} /></Field>
      ) : (
        <div>
          {dishes.map((d) => (
            <div key={d.id} className="count-row">
              <span><b>{d.name}</b><small>{vnd(d.price)}</small></span>
              <input type="number" min="0" step="1" inputMode="numeric" placeholder="0" aria-label={t`Số phần ${d.name}`} value={qty[d.id] ?? ''} onChange={(e) => setQty({ ...qty, [d.id]: e.target.value })} />
              <span>{t('phần')}</span>
            </div>
          ))}
          {data && !dishes.length && <p className="muted">{t('Chưa có món nào. Thêm món ở Sổ tồn kho, mục Món.')}</p>}
        </div>
      )}
      <Picks label={t('Kênh bán')} options={CHANNELS} value={v.channel} onPick={set('channel')} />
      <FundField label={t('Tiền vào quỹ')} funds={funds} value={v.fund_id} onChange={set('fund_id')} />
      <DayField value={v.date} onChange={set('date')} />
      <Field label={t('Ghi chú')}><input value={v.note} maxLength={200} onChange={set('note')} /></Field>
    </FormSheet>
  );
}
