// Ô nhập số tiền có định dạng 1.000.000
import { Icon } from '../../../core/Icon.jsx';
import { digits, money } from './fmt.js';

/** Một ô tiền: nhãn + giải thích bên trái, ô nhập lớn bên phải (hoặc số khi chỉ xem) */
export default function MoneyField({ label, icon, help, value, onChange, editable, locked, count, big, lockText }) {
  const shown = value === '' || value == null ? '' : !count && value !== '-' ? Number(value).toLocaleString('vi-VN') : value;
  return (
    <label className={'mf' + (big ? ' big' : '') + (locked ? ' locked' : '')}>
      <span className="mf-icon">
        <Icon name={icon} />
      </span>
      <span className="mf-text">
        <b>{label}</b>
        {(locked ? lockText : help) && <small>{locked ? lockText : help}</small>}
      </span>
      {editable && !locked ? (
        <span className="mf-input">
          <input inputMode="numeric" value={shown} placeholder="0" onChange={(e) => onChange(digits(e.target.value))} />
          <em>{count ? 'bill' : 'đ'}</em>
        </span>
      ) : (
        <span className="mf-value">{count ? (value ?? '–') : money(value)}</span>
      )}
    </label>
  );
}
