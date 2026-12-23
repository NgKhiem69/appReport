// Các mảnh ghép của form: ô nhập có nhãn, công tắc bật / tắt, hàng nút chọn, và useSave (chạy lệnh lưu + bắt lỗi)
import { useState } from 'react';
import { Icon } from './Icon.jsx';
import { t } from './lang/index.js';

/** as="div" khi ô bên trong đã là <label> (vd DateInput) */
export const Field = ({ label, hint, as: Tag = 'label', children }) => (
  <Tag className="field">
    {label}
    {children}
    {hint && <small>{hint}</small>}
  </Tag>
);

export function EmailInput(props) {
  return (
    <input
      type="email"
      inputMode="email"
      placeholder={t('vd ten@gmail.com')}
      onInvalid={(e) => e.currentTarget.setCustomValidity(t('Gmail chưa đúng định dạng, vd ten@gmail.com'))}
      onInput={(e) => e.currentTarget.setCustomValidity('')}
      {...props}
    />
  );
}

export const Toggle = ({ on, onChange, disabled, children }) => (
  <button type="button" className="toggle" role="switch" aria-checked={!!on} disabled={disabled} onClick={() => onChange(!on)}>
    <span>{children}</span>
    <i />
  </button>
);

/** Hàng nút chọn. options: [[khóa, nhãn, chú thích]]. value là 1 khóa, hoặc mảng khóa nếu chọn được nhiều */
export function Picks({ label, options, value, onPick }) {
  const many = Array.isArray(value);
  return (
    <div className="field" role="group" aria-label={label}>
      {label}
      <div className="picks">
        {options.map(([k, text, hint]) => {
          const on = many ? value.includes(k) : value === k;
          return (
            <button key={k} type="button" aria-pressed={on} onClick={() => onPick(many ? (on ? value.filter((x) => x !== k) : [...value, k]) : k)}>
              {many && on && !hint && <Icon name="check-lg" />}
              <span>{text}{hint && <small>{hint}</small>}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** const { busy, err, run } = useSave(); run(async () => {...}) trả về true nếu làm xong, false nếu lỗi (err có câu báo lỗi) */
export function useSave() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async (fn) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      return true;
    } catch (e) {
      setErr(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, run };
}
