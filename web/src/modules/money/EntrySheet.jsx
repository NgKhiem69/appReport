// Ghi hoặc sửa 1 khoản chi phí / thu khác
import { useState } from 'react';
import { api, todayVN } from '../../core/api.js';
import { Field, Picks } from '../../core/Form.jsx';
import { FormSheet, MoneyInput, FundField, DayField } from '../../core/book.jsx';
import { t } from '../../core/lang/index.js';
import { EXPENSES, INCOMES, catLabel } from './labels.js';

export default function EntrySheet({ kind, entry, branchId, funds, onClose, onDone }) {
  const [start] = useState(() => (entry ? { ...entry, note: entry.note || '' } : { category: '', amount: '', fund_id: funds[0].id, date: todayVN(), note: '' }));
  const [v, setV] = useState(start);
  const set = (k) => (x) => setV({ ...v, [k]: x?.target ? x.target.value : x });
  const list = kind === 'expense' ? EXPENSES : INCOMES;
  const { category, amount, fund_id, date, note } = v;
  return (
    <FormSheet
      title={kind === 'expense' ? t('Chi phí') : t('Thu khác')} dirty={v !== start} disabled={!category} onClose={onClose} onDone={onDone}
      onSave={() => api('/money/entries' + (entry ? '/' + entry.id : ''), { method: entry ? 'PUT' : 'POST', body: { kind, category, amount, fund_id, date, note, branch_id: branchId } })}
    >
      <Field label={t('Số tiền (đ)')}><MoneyInput value={amount} required onChange={set('amount')} /></Field>
      <Picks label={t('Loại')} options={(category && !list.includes(category) ? [...list, category] : list).map((c) => [c, catLabel(c)])} value={category} onPick={set('category')} />
      <FundField label={kind === 'expense' ? t('Trả bằng') : t('Tiền vào quỹ')} funds={funds} value={fund_id} onChange={set('fund_id')} />
      <DayField value={date} onChange={set('date')} />
      <Field label={t('Ghi chú')}><input value={note} maxLength={200} onChange={set('note')} /></Field>
    </FormSheet>
  );
}
