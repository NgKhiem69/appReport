// Các ca chốt của 1 ngày: 4 số tổng của ngày + thẻ từng ca (đã gửi / chưa gửi, khớp / lệch). Dùng ở tab Theo tháng và Lịch sử.
import { hhmm } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { money } from './form/fmt.js';
import { MISMATCH, mismatchLabel } from './form/IssuesBox.jsx';

const STATUS = { draft: ['Chưa gửi', 'gray'], submitted: ['Chờ xác nhận', 'yellow'], confirmed: ['Đã xác nhận', 'green'] };
export const shortShift = (n) => n.replace(/^Chốt ca\s*/, '');

/** Màu trạng thái 1 ca trên lịch: ok (đã xác nhận, khớp) · wait (đã gửi, chờ xác nhận) · bad (lệch) · miss (hết giờ chưa gửi) · none (chưa tới giờ) */
export function shiftTone(s) {
  if (s.status === 'draft') return s.closed ? 'miss' : 'none';
  if (s.mismatch && s.mismatch !== 'khop') return 'bad';
  return s.status === 'confirmed' ? 'ok' : 'wait';
}

const signed = (n) => (n > 0 ? '+' : '') + money(n);

export default function DayShifts({ day, onOpen }) {
  const sent = day.shifts.filter((s) => s.status !== 'draft');
  const many = new Set(day.shifts.map((s) => s.branch_name)).size > 1;
  return (
    <>
      <div className="stats">
        <div className="card stat"><small>Tiền mặt</small><b>{money(day.cash_sales)}</b></div>
        <div className="card stat"><small>Chuyển khoản</small><b>{money(day.transfer)}</b></div>
        <div className="card stat"><small>App giao hàng</small><b>{money(day.delivery_app)}</b></div>
        <div className="card stat">
          <small>Lệch két</small>
          <b className={day.cash_diff ? 'text-red' : sent.length ? 'text-green' : ''}>{sent.length ? (day.cash_diff ? signed(day.cash_diff) : 'Khớp') : '–'}</b>
        </div>
      </div>
      <div className="day-shifts">
        {day.shifts.map((s) => {
          const tone = shiftTone(s);
          const [label, color] = STATUS[s.status] || STATUS.draft;
          return (
            <button key={s.code} className={'card day-shift tone-' + tone} onClick={() => onOpen(day.date, s.code)}>
              <div className="day-shift-head">
                <b>Ca {shortShift(s.slot_name)}</b>
                <span className="closing-badges">
                  <span className={'badge ' + color}>{label}</span>
                  {s.mismatch && (
                    <span className={'badge ' + MISMATCH[s.mismatch][1]}>
                      {tone === 'bad' && <Icon name="exclamation-triangle-fill" />} {mismatchLabel(s.mismatch, s.edit_count)}
                      {s.cash_diff ? ' ' + signed(s.cash_diff) : ''}
                    </span>
                  )}
                </span>
              </div>
              {s.status === 'draft' ? (
                <div className="muted small">{s.closed ? 'Hết giờ mà chưa có phiếu chốt ca' : 'Chưa tới giờ chốt hoặc đang nhập'}{many ? ' · ' + s.branch_name : ''}</div>
              ) : (
                <>
                  <div className="muted small">
                    {many ? s.branch_name + ' · ' : ''}{s.user_name || '—'} · gửi {s.submitted_at ? hhmm(s.submitted_at) : '—'}
                    {s.confirmer_name ? ' · xác nhận: ' + s.confirmer_name : ''}
                  </div>
                  <div className="day-shift-money">
                    <span><small>Tiền mặt</small>{money(s.cash_sales)}</span>
                    <span><small>Chuyển khoản</small>{money(s.transfer)}</span>
                    <span><small>Két dự kiến</small>{money(s.expected_cash)}</span>
                    <span><small>Két thực tế</small>{money(s.closing_cash)}</span>
                  </div>
                  {(s.stock_match === 0 || (tone === 'bad' && s.note)) && (
                    <div className="small">
                      {s.stock_match === 0 && <span className="badge red">Đồ khô lệch</span>} {tone === 'bad' && s.note ? 'Lý do: ' + s.note : ''}
                    </div>
                  )}
                </>
              )}
              <span className="day-shift-open muted small">Xem phiếu <Icon name="chevron-right" /></span>
            </button>
          );
        })}
      </div>
    </>
  );
}
