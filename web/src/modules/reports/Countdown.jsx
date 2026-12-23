// Vòng thời gian còn lại đến lúc khung đóng, chạy mỗi giây
import { useEffect, useState } from 'react';
import { t } from '../../core/lang/index.js';
import './countdown.css';

const R = 36;
const ROUND = 2 * Math.PI * R;

export default function Countdown({ from, to }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const end = new Date(to).getTime();
  const left = Math.max(0, Math.round((end - now) / 1000));
  const share = Math.min(1, left / ((end - new Date(from).getTime()) / 1000));
  const pad = (n) => String(n).padStart(2, '0');
  const min = Math.floor(left / 60);
  const text = min >= 100 ? `${Math.floor(min / 60)}h${pad(min % 60)}` : `${pad(min)}:${pad(left % 60)}`; // khung dài thì hiện giờ
  return (
    <div className={'ring' + (left < 180 ? ' low' : '')}>
      <svg viewBox="0 0 84 84" aria-hidden="true">
        <circle cx="42" cy="42" r={R} />
        <circle cx="42" cy="42" r={R} strokeDasharray={ROUND} strokeDashoffset={ROUND * (1 - share)} />
      </svg>
      <span><b>{text}</b><small>{t('còn lại')}</small></span>
    </div>
  );
}
