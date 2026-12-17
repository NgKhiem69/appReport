// Đếm két theo mệnh giá tiền (500k, 200k…) → tự cộng tổng
import { Icon } from '../../../core/Icon.jsx';
import { money } from './fmt.js';

const short = (d) => (d >= 1000 ? d / 1000 + 'k' : d);

/** Đếm két theo mệnh giá: nhập số tờ, tự cộng tổng */
export default function CashCounter({ denoms, counts, onChange, editable }) {
  const n = (d) => Number(counts?.[d]) || 0;
  const set = (d, v) => onChange({ ...counts, [d]: Math.max(0, v) || '' });
  const total = denoms.reduce((a, d) => a + d * n(d), 0);
  return (
    <div className="counter">
      {denoms.map((d) => (
        <div key={d} className={'denom' + (n(d) ? ' has' : '')}>
          <span className="note">{short(d)}</span>
          {editable ? (
            <span className="stepper">
              <button type="button" onClick={() => set(d, n(d) - 1)} aria-label="Bớt 1 tờ">
                <Icon name="dash" />
              </button>
              <input inputMode="numeric" value={counts?.[d] ?? ''} placeholder="0" onChange={(e) => set(d, Number(e.target.value.replace(/\D/g, '')))} />
              <button type="button" onClick={() => set(d, n(d) + 1)} aria-label="Thêm 1 tờ">
                <Icon name="plus" />
              </button>
            </span>
          ) : (
            <b>{n(d)} tờ</b>
          )}
          <span className="sub">{n(d) ? money(d * n(d)) : ''}</span>
        </div>
      ))}
      <div className="counter-total">
        Tổng đếm được <b>{money(total)} đ</b>
      </div>
    </div>
  );
}
