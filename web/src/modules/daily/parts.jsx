// Mảnh ghép chung của Sổ bánh và Sổ tủ lạnh: ảnh món, nút − số +, giữ các ô vừa sửa rồi lưu 1 lần, chọn ngày
import { useState } from 'react';
import { api, dateVN, hhmm, todayVN } from '../../core/api.js';
import { useSave } from '../../core/Form.jsx';
import { addDays, num } from '../../core/book.jsx';
import DateInput from '../../core/DateInput.jsx';
import { Icon } from '../../core/Icon.jsx';
import { t } from '../../core/lang/index.js';
import './daily.css';

export const ItemPhoto = ({ item, icon }) => (
  <span className="item-photo">{item.photo ? <img src={item.photo} alt="" loading="lazy" /> : <Icon name={icon} />}</span>
);

/** "Tân, 06:20" */
export const whoWhen = (c) => (c ? `${c.name}, ${hhmm(c.at)}` : '');

/** Nút − số +. value '' là chưa ghi */
export function Stepper({ label, value, onChange, disabled, decimal }) {
  const n = Number(value || 0);
  const step = (d) => onChange(String(Math.min(9999, Math.max(0, Math.round((n + d) * 1000) / 1000))));
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" disabled={disabled || (n <= 0 && value !== '')} aria-label={t`Bớt ${label}`} onClick={() => step(-1)}><Icon name="dash-lg" /></button>
      <input
        type="number" inputMode={decimal ? 'decimal' : 'numeric'} step={decimal ? 'any' : 1} min="0" max="9999" placeholder="–" aria-label={label}
        value={value} disabled={disabled} onFocus={(e) => e.target.select()} onChange={(e) => onChange(e.target.value)}
      />
      <button type="button" disabled={disabled} aria-label={t`Thêm ${label}`} onClick={() => step(1)}><Icon name="plus-lg" /></button>
    </div>
  );
}

/**
 * Các ô vừa sửa mà chưa lưu. path: '/daily/cakes' hoặc '/daily/fridge'.
 * Mỗi ô gửi kèm "was" = số đang thấy trên màn hình, để máy chủ biết nếu người khác vừa ghi trước
 */
export function useCounts({ path, branchId, data, reload }) {
  const [edits, setEdits] = useState({}); // { 'id:bước': '12' }
  const [saved, setSaved] = useState(false);
  const { busy, err, run } = useSave();
  const savedQty = (item, step) => item[step]?.qty ?? null;
  const isNew = (item, step) => {
    const v = edits[`${item.id}:${step}`];
    return v !== undefined && v !== '' && Number(v) !== savedQty(item, step);
  };
  const steps = ['am', 'pm', 'left', 'count'];
  const rows = (data?.items || []).flatMap((i) => steps.filter((s) => isNew(i, s)).map((s) => ({ item_id: i.id, step: s, qty: Number(edits[`${i.id}:${s}`]), was: savedQty(i, s) })));
  const send = async (method, more, list) => {
    const done = await run(() => api(path + more, { method, body: { branch_id: branchId, date: data.date, rows: list } }));
    if (done) setEdits({});
    setSaved(done);
    await reload(); // lỗi cũng tải lại, để thấy số người khác vừa ghi
    return done;
  };
  return {
    rows, busy, err, saved,
    reset: () => { setEdits({}); setSaved(false); },
    value: (item, step) => edits[`${item.id}:${step}`] ?? item[step]?.qty ?? '',
    isNew,
    set: (item, step, v) => { setSaved(false); setEdits((e) => ({ ...e, [`${item.id}:${step}`]: v })); },
    save: (list = rows) => send('PUT', '', list),
    close: () => send('POST', '/close', rows),
  };
}

/** Thanh lưu dính cuối màn hình */
export const SaveBar = ({ counts, children, label = t('Lưu'), disabled = !counts.rows.length, onSave = () => counts.save() }) => (
  <>
    {counts.err && <div className="error" role="alert">{counts.err}</div>}
    <div className="card sticky-actions">
      <span>{counts.rows.length ? t`${counts.rows.length} số chưa lưu` : counts.saved ? <span className="text-green"><Icon name="check-lg" /> {t('Đã lưu')}</span> : children}</span>
      <button className="btn primary" disabled={counts.busy || disabled} onClick={onSave}>{counts.busy ? t('Đang lưu…') : label}</button>
    </div>
  </>
);

/** Chọn ngày xem sổ của quản lý */
export function DayNav({ date, onChange }) {
  const go = (d) => d && d <= todayVN() && onChange(d);
  return (
    <div className="book-top day-nav">
      <button className="round-btn" aria-label={t('Ngày trước')} onClick={() => go(addDays(date, -1))}><Icon name="chevron-left" /></button>
      <DateInput value={date} max={todayVN()} onChange={(e) => go(e.target.value)} />
      <button className="round-btn" aria-label={t('Ngày sau')} disabled={date >= todayVN()} onClick={() => go(addDays(date, 1))}><Icon name="chevron-right" /></button>
    </div>
  );
}

export const lastCount = (i) => (i.last ? t`Lần trước ${num(i.last.qty)} ${i.unit}, ${dateVN(i.last.date).slice(0, 5)}` : t('Chưa đếm lần nào'));
