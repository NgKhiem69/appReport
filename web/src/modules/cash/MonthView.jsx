// Xem chốt ca theo tháng: mỗi ngày đã qua 1 thẻ gồm 4 ca (đã gửi / chưa gửi, khớp / lệch), bấm ca để mở phiếu
import { useEffect, useState } from 'react';
import { api, dateVN, todayVN } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { money } from './ClosingForm.jsx';
import { mismatchLabel } from './form/IssuesBox.jsx';

const STATUS = { draft: ['Chưa gửi', 'gray'], submitted: ['Đã gửi', 'yellow'], confirmed: ['Đã xác nhận', 'green'] };
const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const shortShift = (n) => n.replace(/^Chốt ca\s*/, '');

export default function MonthView({ branchId, onOpen }) {
  const thisMonth = todayVN().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    setData(null);
    setErr('');
    let alive = true;
    api(`/cash/month?month=${month}${branchId ? '&branch_id=' + branchId : ''}`)
      .then((d) => alive && setData(d))
      .catch((e) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, [month, branchId]);

  const days = data?.days || [];
  const all = days.flatMap((d) => d.shifts);
  const sent = all.filter((s) => s.status !== 'draft');
  const sum = (k) => days.reduce((a, d) => a + d[k], 0);

  return (
    <>
      <div className="toolbar">
        <label className="muted small">Tháng</label>
        <input type="month" value={month} max={thisMonth} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Tháng" />
      </div>
      {err && <div className="error">{err}</div>}
      {!data ? (
        !err && <div className="muted">Đang tải…</div>
      ) : !days.length ? (
        <div className="card muted">Tháng này chưa có ca chốt nào.</div>
      ) : (
        <>
          <div className="stats">
            <div className="card stat"><small>Tiền mặt bán</small><b>{money(sum('cash_sales'))}</b></div>
            <div className="card stat"><small>Chuyển khoản</small><b>{money(sum('transfer'))}</b></div>
            <div className="card stat"><small>Ca đã gửi</small><b>{sent.length}/{all.length}</b></div>
            <div className="card stat">
              <small>Ca lệch</small>
              <b className={sent.some((s) => s.mismatch !== 'khop') ? 'text-red' : 'text-green'}>{sent.filter((s) => s.mismatch !== 'khop').length}</b>
            </div>
          </div>
          {days.map((d) => (
            <div key={d.date} className="card month-day">
              <div className="month-day-head">
                <b>{WEEKDAY[new Date(d.date + 'T12:00:00+07:00').getDay()]} {dateVN(d.date)}</b>
                <span className="muted small">Tiền mặt {money(d.cash_sales)} · CK {money(d.transfer)} · App {money(d.delivery_app)}</span>
              </div>
              <div className="month-day-shifts">
                {d.shifts.map((s) => {
                  const [label, color] = STATUS[s.status] || STATUS.draft;
                  const many = new Set(d.shifts.map((x) => x.branch_name)).size > 1;
                  return (
                    <button key={s.code} className="shift-chip" onClick={() => onOpen(d.date, s.code)}>
                      <b>{shortShift(s.slot_name)}</b>
                      <small>{many ? s.branch_name + ' · ' : ''}{s.user_name || '—'}</small>
                      <span className={'badge ' + color}>{label}</span>
                      {s.mismatch && (
                        <span className={'badge ' + (s.mismatch === 'khop' ? 'green' : 'red')}>
                          {s.mismatch !== 'khop' && <Icon name="exclamation-triangle-fill" />} {mismatchLabel(s.mismatch, s.edit_count)}
                          {s.cash_diff ? ` ${s.cash_diff > 0 ? '+' : ''}${money(s.cash_diff)}` : ''}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </>
      )}
    </>
  );
}
