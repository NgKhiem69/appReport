// Kết quả AI của 1 ảnh: điểm giống mẫu, nhận xét, giờ in trên ảnh, cảnh báo
import { FLAG_LABEL } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import { t, ts } from '../../../core/lang/index.js';

export default function AiBox({ photo, aiEnabled }) {
  if (!photo) return null;
  if (photo.ai_status === 'pending') return <div className="ai muted"><Icon name="robot" /> {t('AI đang chấm ảnh…')}</div>;
  if (photo.ai_status === 'error') return <div className="ai muted"><Icon name="robot" /> {t('AI chưa chấm được:')} {ts(photo.ai_reason)}</div>;
  const st = photo.stamp;
  const flags = photo.flags || [];
  const done = photo.ai_status === 'done';
  const off = photo.ai_status === 'skipped' && !aiEnabled;
  if (!done && !off && !st?.has_stamp && !flags.length) return null;
  const good = photo.ai_verdict === 'dat';
  return (
    <div className="ai">
      {done && (
        <>
          <div className="ai-line">
            <span className={'badge ' + (good ? 'green' : 'yellow')}>{t('Giống mẫu')} {photo.ai_score}%</span>
            <b>{good ? t('AI thấy đạt') : t('AI thấy cần xem lại')}</b>
          </div>
          {photo.ai_reason && <div className="small">{photo.ai_reason}</div>}
        </>
      )}
      {off && <div className="muted small">{t('AI chưa bật, quản lý sẽ xem và duyệt.')}</div>}
      {st?.has_stamp && (
        <div className="small muted"><Icon name="clock" /> {t('Giờ trên ảnh:')} {[st.time, st.date, st.name, st.code && t`mã ${st.code}`].filter(Boolean).join(' · ')}</div>
      )}
      {flags.map((f) => <div key={f} className="flag"><Icon name="exclamation-triangle-fill" /> {FLAG_LABEL[f] || f}</div>)}
    </div>
  );
}
