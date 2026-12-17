// Hộp kết quả AI của 1 ảnh: điểm giống mẫu, nhận xét, cờ cảnh báo
import { FLAG_LABEL } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';

export default function AiBox({ photo, aiEnabled }) {
  if (!photo) return null;
  if (photo.ai_status === 'pending') return <div className="ai muted"><Icon name="robot" /> AI đang chấm ảnh…</div>;
  if (photo.ai_status === 'error') return <div className="ai muted"><Icon name="robot" /> AI lỗi: {photo.ai_reason}</div>;
  const flags = photo.flags || [];
  const st = photo.stamp;
  return (
    <div className="ai">
      {photo.ai_status === 'done' && (
        <div className="ai-head">
          <span className={'score ' + (photo.ai_verdict === 'dat' ? 'good' : 'bad')}>{photo.ai_score}%</span>
          <div>
            <b>AI: {photo.ai_verdict === 'dat' ? 'Đạt' : 'Cần xem lại'}</b> <span className="muted small">· giống mẫu {photo.ai_score}%, cần từ 40% và giờ chụp trong khung</span>
            <div className="small">{photo.ai_reason}</div>
          </div>
        </div>
      )}
      {photo.ai_status === 'skipped' && !aiEnabled && <div className="muted small">AI chưa bật – quản lý duyệt tay.</div>}
      {st?.has_stamp && (
        <div className="stamp small muted">
          <Icon name="clock" /> {st.time} {st.date}
          {st.name && ` · ${st.name}`}
          {st.code && ` · Mã ${st.code}`}
        </div>
      )}
      {flags.map((f) => (
        <div key={f} className="flag">
          <Icon name="exclamation-triangle-fill" /> {FLAG_LABEL[f] || f}
        </div>
      ))}
    </div>
  );
}
