// Mức nhắc của chi nhánh. Chuông báo mỗi sáng từ 8 giờ
import { useEffect, useState } from 'react';
import { api } from '../../core/api.js';
import Sheet from '../../core/Sheet.jsx';
import { Field } from '../../core/Form.jsx';
import { useLoad, FormSheet, MoneyInput, Loading } from '../../core/book.jsx';
import { t } from '../../core/lang/index.js';

export default function AlertSheet({ branchId, onClose, onDone }) {
  const { data, err } = useLoad('/money/settings?branch_id=' + branchId);
  const [v, setV] = useState(null);
  useEffect(() => { if (data) setV(data.settings); }, [data]);
  if (!v) return <Sheet title={t('Mục tiêu và mức nhắc')} onClose={onClose}><Loading err={err} /></Sheet>;
  const set = (k) => (x) => setV({ ...v, [k]: x?.target ? x.target.value : x });
  const whole = (k, label, hint) => <Field label={label} hint={hint}><input type="number" min="0" step="1" inputMode="numeric" required value={v[k]} onChange={set(k)} /></Field>;
  return (
    <FormSheet title={t('Mục tiêu và mức nhắc')} dirty={v !== data.settings} onClose={onClose} onDone={onDone} onSave={() => api('/money/settings', { method: 'PUT', body: { ...v, branch_id: branchId } })}>
      <Field label={t('Mục tiêu doanh thu mỗi ngày (đ)')} hint={t('Để 0 thì không nhắc')}><MoneyInput value={v.revenue_goal} onChange={set('revenue_goal')} /></Field>
      <Field label={t('Nhắc khi tiền mặt dưới (đ)')} hint={t('Để 0 thì không nhắc')}><MoneyInput value={v.low_cash} onChange={set('low_cash')} /></Field>
      {whole('cogs_pct', t('Nhắc khi giá vốn vượt (% doanh thu)'))}
      {whole('labor_pct', t('Nhắc khi lương vượt (% doanh thu)'))}
      {whole('expiry_days', t('Nhắc trước khi hết hạn (ngày)'))}
      <div className="notice">{t('Chuông báo mỗi sáng từ 8 giờ. Phần tiền chỉ quản trị thấy, phần kho quản lý cũng thấy.')}</div>
    </FormSheet>
  );
}
