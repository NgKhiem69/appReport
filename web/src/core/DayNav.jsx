// Chọn ngày: lùi / tiến 1 ngày, bấm vào ngày để mở lịch. Dùng cho sổ tồn và thu ngân
import { todayVN } from './api.js';
import DateInput from './DateInput.jsx';
import { Icon } from './Icon.jsx';
import { t } from './lang/index.js';

const addDays = (ymd, n) => new Date(new Date(ymd + 'T12:00:00Z').getTime() + n * 86400000).toISOString().slice(0, 10);

export default function DayNav({ value, onChange }) {
  const today = todayVN();
  const date = value || today;
  return (
    <div className="day-nav">
      <button type="button" className="round-btn" aria-label={t('Hôm trước')} onClick={() => onChange(addDays(date, -1))}><Icon name="chevron-left" /></button>
      <DateInput value={value} max={today} onChange={(e) => e.target.value && onChange(e.target.value)} />
      <button type="button" className="round-btn" aria-label={t('Hôm sau')} disabled={date >= today} onClick={() => onChange(addDays(date, 1))}><Icon name="chevron-right" /></button>
      {date < today && <button type="button" className="btn ghost" onClick={() => onChange(today)}>{t('Hôm nay')}</button>}
    </div>
  );
}
