// Đếm két theo mệnh giá: nhập số tờ, tự cộng tổng
import { Icon } from '../../../core/Icon.jsx';
import { money } from './fmt.js';
import { t } from '../../../core/lang/index.js';

const short = (d) => (d >= 1000 ? d / 1000 + 'k' : d);

export default function CashCounter({ denoms, counts, onChange, editable }) {
  const n = (d) => Number(counts?.[d]) || 0;
  const set = (d, v) => onChange({ ...counts, [d]: Math.max(0, v) || '' });
  const total = denoms.reduce((a, d) => a + d * n(d), 0);
  return (
    <>
      <div className="counter">
        {denoms.map((d) => (
          <div key={d} className={'denom' + (n(d) ? ' has' : '')}>
            <b>{short(d)}</b>
            {editable ? (
              <span className="stepper">
                <button type="button" onClick={() => set(d, n(d) - 1)} disabled={!n(d)} aria-label={t`Bớt 1 tờ ${short(d)}`}><Icon name="dash-lg" /></button>
                <input inputMode="numeric" aria-label={t`Số tờ ${short(d)}`} value={counts?.[d] ?? ''} placeholder="0" onChange={(e) => set(d, Number(e.target.value.replace(/\D/g, '')))} />
                <button type="button" onClick={() => set(d, n(d) + 1)} aria-label={t`Thêm 1 tờ ${short(d)}`}><Icon name="plus-lg" /></button>
              </span>
            ) : (
              <span>{t`${n(d)} tờ`}</span>
            )}
            <span className="denom-sum">{n(d) ? money(d * n(d)) : ''}</span>
          </div>
        ))}
      </div>
      <div className="step-total">{t('Tổng đếm được')} <b>{money(total)} đ</b></div>
    </>
  );
}
