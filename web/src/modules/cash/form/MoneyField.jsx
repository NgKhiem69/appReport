// 1 ô tiền: nhãn bên trái, ô nhập bên phải, tự thêm dấu chấm hàng nghìn
import { digits, money } from './fmt.js';

export default function MoneyField({ label, help, value, onChange, count }) {
  const shown = value === '' || value == null ? '' : value !== '-' ? Number(value).toLocaleString('vi-VN') : value;
  return (
    <label className="mf">
      <span className="grow">{label}{help && <small>{help}</small>}</span>
      {onChange ? (
        <span className="mf-input">
          <input inputMode="numeric" autoComplete="off" value={shown} placeholder="0" onChange={(e) => onChange(digits(e.target.value))} />
          <em>{count ? 'bill' : 'đ'}</em>
        </span>
      ) : (
        <b>{count ? (value === '' || value == null ? '–' : value) : money(value)}</b>
      )}
    </label>
  );
}
