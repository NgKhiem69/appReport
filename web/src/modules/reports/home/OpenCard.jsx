// Thẻ khung đang mở: vòng đếm ngược, các ảnh phải chụp, nút gửi ảnh
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ROLE_LABEL, api, hhmm } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import { shiftName, slotParts, slotTitle } from '../state.js';
import Countdown from '../Countdown.jsx';
import { t } from '../../../core/lang/index.js';

/** Các ảnh phải chụp: ảnh đã nộp rõ nét, ảnh mẫu mờ là chưa chụp */
function Shots({ code }) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    api('/sessions/' + code).then((d) => setItems(d.items)).catch(() => setItems([]));
  }, [code]);
  if (!items) return <div className="shots" />;
  return (
    <div className="shots">
      {items.slice(0, 3).map((it) => {
        const done = !!it.photo?.url;
        const src = it.photo?.url || it.sample_url;
        return (
          <div key={it.id} className={'shot' + (done ? ' done' : '')}>
            {src ? <img src={src} alt="" /> : <span className="shot-ph"><Icon name="image" /></span>}
            <i><Icon name={done ? 'check-lg' : 'camera'} /></i>
            {it.title}
          </div>
        );
      })}
    </div>
  );
}

export default function OpenCard({ s, compact, showBranch }) {
  const { group, moment, shift } = slotParts(s);
  const again = s.sub_status === 'rejected';
  const sub = [moment && shiftName(shift), group !== ROLE_LABEL[s.role] && ROLE_LABEL[s.role], showBranch && s.branch_name].filter(Boolean).join(' · ');
  return (
    <article className={'card open-card' + (compact ? ' compact' : '')}>
      <div className="open-head">
        <Countdown from={s.opens_at} to={s.closes_at} />
        <div className="grow">
          <h3>{slotTitle(s)}</h3>
          <div className="muted small">{sub}{sub && ' · '}{t('nhận ảnh đến')} {hhmm(s.closes_at)}</div>
          {again && <span className="badge red">{t('Không đạt, cần chụp lại')}</span>}
          {!again && s.state === 'tre' && <span className="badge orange">{t('Đã quá hạn, gửi ngay')}</span>}
        </div>
      </div>
      {!compact && <Shots code={s.code} />}
      <Link to={'/bao-cao?s=' + s.code} className="btn primary open-go">
        <Icon name="camera-fill" /> {again ? t('Chụp lại') : s.photo_count > 0 ? t('Làm tiếp') : compact || !s.item_count ? t('Gửi ảnh') : t`Gửi ${s.item_count} ảnh`}
      </Link>
    </article>
  );
}
