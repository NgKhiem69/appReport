// Ô nhập giờ kiểu 24h, giống nhau trên mọi máy (ô giờ có sẵn của trình duyệt có máy hiện AM/PM). Gõ 7, 730, 7:30 hay 7h30 đều được
import { useEffect, useState } from 'react';

/** "730" → "07:30"; gõ sai → null. 24:00 là nửa đêm, tính như 00:00 */
export function readTime(text) {
  const m = /^(\d{1,2})(?:[:h.\s]?(\d{2}))?h?$/.exec(text.trim().toLowerCase());
  if (!m) return null;
  const [h, min] = [Number(m[1]), Number(m[2] || 0)];
  if (h > 24 || min > 59 || (h === 24 && min)) return null;
  return `${String(h % 24).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export default function TimeInput({ value, onChange, ...rest }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const done = () => {
    const v = readTime(text);
    setText(v || value); // gõ sai thì trả về giờ cũ
    if (v && v !== value) onChange(v);
  };
  return (
    <input
      {...rest}
      value={text}
      inputMode="numeric"
      maxLength={5}
      autoComplete="off"
      onFocus={(e) => e.target.select()}
      onChange={(e) => setText(e.target.value)}
      onBlur={done}
      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}
    />
  );
}
