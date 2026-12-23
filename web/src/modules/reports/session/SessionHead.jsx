// Đầu trang 1 báo cáo: tên khung, trạng thái, đếm ngược, người nộp, kết quả duyệt
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { dateVN, hhmm } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import Countdown from '../Countdown.jsx';
import { TONE_BADGE, needsPhotos, shiftName, slotParts, slotTitle, slotTone } from '../state.js';
import { t, ts } from '../../../core/lang/index.js';

function PhoneQr({ link }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    QRCode.toDataURL(link, { margin: 1, width: 220 }).then(setSrc);
  }, [link]);
  return (
    <div className="ses-qr only-desk">
      {src && <img src={src} alt={t('Mã QR mở báo cáo này')} />}
      <small>{t('Quét để chụp bằng điện thoại')}</small>
    </div>
  );
}

export default function SessionHead({ s, sub, canEdit }) {
  const row = { ...s, sub_status: sub?.status };
  const [tone, label] = slotTone(row);
  const live = needsPhotos(row);
  const { moment, shift } = slotParts(s);
  return (
    <div className="card ses-head">
      {live && <Countdown from={s.opens_at} to={s.closes_at} />}
      <div className="grow">
        <h2>{slotTitle(s)}</h2>
        <div className="muted">{[moment && shiftName(shift), dateVN(s.date), s.branch_name].filter(Boolean).join(' · ')}</div>
        <div className="badges">
          <span className={'badge ' + (sub?.status === 'rejected' ? 'red' : TONE_BADGE[tone])}>{label}</span>
          {live && s.state === 'tre' && <span className="badge orange">{t('Quá hạn')} {hhmm(s.deadline_at)}{t(', gửi ngay')}</span>}
          {sub?.timeliness === 'tre' && !live && <span className="badge orange">{t('Nộp trễ')}</span>}
        </div>
        {sub?.submitted_at && !canEdit && <div className="muted small">{sub.submitter_name} {t('nộp lúc')} {hhmm(sub.submitted_at)}</div>}
        {sub?.reviewed_at && sub.status !== 'pending' && <div className="muted small">{sub.reviewer_name} {t('duyệt lúc')} {hhmm(sub.reviewed_at)}</div>}
        {s.state === 'chua_mo' && <div className="ses-note"><Icon name="clock" /> {t('Khung mở lúc')} {hhmm(s.opens_at)}{t(', quay lại lúc đó để gửi ảnh.')}</div>}
        {s.state === 'het_gio' && (!sub || sub.status === 'draft') && <div className="ses-note bad"><Icon name="x-circle" /> {t('Khung đã đóng lúc')} {hhmm(s.closes_at)}{t(', không nhận ảnh nữa.')}</div>}
        {sub?.review_note && <div className={'ses-note' + (sub.status === 'rejected' ? ' bad' : '')}><Icon name="chat-left-text" /> {sub.status === 'pending' && t('Lần trước bị trả lại: ')}{ts(sub.review_note)}</div>}
      </div>
      {canEdit && s.link && <PhoneQr link={s.link} />}
    </div>
  );
}
