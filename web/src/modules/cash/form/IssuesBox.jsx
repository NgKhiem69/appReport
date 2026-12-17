// Hộp liệt kê lỗi chốt ca (lệch két, đồ khô sai…) và nhãn trạng thái lệch
import { Icon } from '../../../core/Icon.jsx';

export const MISMATCH = {
  khop: ['Khớp', 'green'],
  lech_tien: ['Lệch tiền', 'red'],
  lech_do_kho: ['Lệch đồ khô', 'red'],
  lech_tien_do_kho: ['Lệch tiền + đồ khô', 'red'],
};
export const mismatchLabel = (mm, edits) => (edits && mm !== 'khop' ? 'Đã sửa · còn ' + MISMATCH[mm][0].toLowerCase() : MISMATCH[mm]?.[0]);

/** Danh sách lỗi tính toán + nhận xét AI ("Vì sao lệch") */
export default function IssuesBox({ issues, mismatch, ai, aiStatus, editCount, forManager }) {
  if (!issues?.length && !ai) {
    return issues ? (
      <div className="issues good">
        <Icon name="shield-check" /> Không thấy lỗi tính toán.
      </div>
    ) : null;
  }
  const errs = issues.filter((i) => i.level === 'error');
  const warns = issues.filter((i) => i.level === 'warn');
  return (
    <div className={'issues ' + (errs.length ? 'bad' : 'warn')}>
      <b>
        {errs.length ? `Vì sao "${mismatchLabel(mismatch, editCount)}"` : 'Cần xem lại'}
      </b>
      <ul>
        {errs.map((i) => (
          <li key={i.text}>
            <Icon name="x-circle-fill" /> {i.text}
          </li>
        ))}
        {warns.map((i) => (
          <li key={i.text} className="w">
            <Icon name="exclamation-triangle-fill" /> {i.text}
          </li>
        ))}
      </ul>
      {aiStatus === 'pending' && (
        <div className="ai-note muted">
          <Icon name="robot" /> AI đang phân tích…
        </div>
      )}
      {ai && (
        <div className="ai-note">
          <div>
            <Icon name="robot" /> <b>AI nhận xét:</b> {ai.summary}
          </div>
          {ai.causes?.length > 0 && (
            <ul>
              {ai.causes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <small className="muted">
        {forManager
          ? 'Hỏi thu ngân, ghi cách xử lý vào ô ghi chú rồi bấm Xác nhận – hoặc Yêu cầu sửa.'
          : errs.length
            ? 'Kiểm tra lại số liệu. Nếu đúng là lệch, ghi lý do vào ô ghi chú rồi mới gửi.'
            : 'Chỉ là cảnh báo – kiểm tra lại cho chắc rồi gửi.'}
      </small>
    </div>
  );
}
