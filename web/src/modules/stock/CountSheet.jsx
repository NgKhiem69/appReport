// Kiểm kê: gõ số đếm thật. Bỏ trống dòng nào thì dòng đó giữ nguyên
import { useState } from 'react';
import { api, todayVN } from '../../core/api.js';
import { Picks } from '../../core/Form.jsx';
import { FormSheet, QtyInput, DayField, num } from '../../core/book.jsx';
import { t } from '../../core/lang/index.js';

export default function CountSheet({ list, branchId, onClose, onDone }) {
  const [counts, setCounts] = useState({});
  const [when, setWhen] = useState('end');
  const [date, setDate] = useState(todayVN());
  const done = Object.entries(counts).filter(([, x]) => x !== '');
  return (
    <FormSheet
      title={t('Kiểm kê')} dirty={done.length > 0} disabled={!done.length} onClose={onClose} onDone={onDone} saveLabel={t`Lưu ${done.length} số đếm`}
      onSave={() => api('/stock/counts', { method: 'POST', body: { branch_id: branchId, date, morning: when === 'start', counts: done.map(([id, qty]) => ({ ingredient_id: Number(id), qty })) } })}
    >
      <Picks
        label={t('Đếm lúc nào')} value={when} onPick={setWhen}
        options={[['start', t('Đầu ngày'), t('trước khi bán, nhập hàng')], ['end', t('Cuối ngày'), t('sau khi bán, nhập hàng')]]}
      />
      <DayField value={date} onChange={setDate} />
      <div>
        {list.map((i) => (
          <div key={i.id} className="count-row">
            <span><b>{i.name}</b><small>{t`Trên sổ ${num(i.qty)}`}</small></span>
            <QtyInput aria-label={i.name} value={counts[i.id] ?? ''} placeholder="" onChange={(x) => setCounts({ ...counts, [i.id]: x })} />
            <span>{i.unit}</span>
          </div>
        ))}
      </div>
    </FormSheet>
  );
}
