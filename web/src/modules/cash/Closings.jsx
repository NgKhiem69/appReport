// Lịch sử chốt ca: lọc theo ngày, tổng tiền mặt / chuyển khoản / app, số ca lệch két
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, dateVN, hhmm, todayVN } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { money } from './ClosingForm.jsx';
import { mismatchLabel } from './form/IssuesBox.jsx';
import DateInput from '../../core/DateInput.jsx';

const SUB = { submitted: ['Chờ xác nhận', 'yellow'], confirmed: ['Đã xác nhận', 'green'] };
const daysAgo = (n) => {
  const d = new Date(todayVN() + 'T12:00:00+07:00');
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};

// Lịch sử chốt ca thu ngân (quản lý / kế toán đối chiếu)
export default function Closings({ branchId }) {
  const [from, setFrom] = useState(daysAgo(6));
  const [to, setTo] = useState(todayVN());
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    setData(null);
    api(`/cash/history?from=${from}&to=${to}${branchId ? '&branch_id=' + branchId : ''}`)
      .then(setData)
      .catch((e) => setErr(e.message));
  }, [from, to, branchId]);

  const rows = data?.closings || [];
  const sum = (k) => rows.reduce((a, c) => a + (c[k] || 0), 0);

  return (
    <>
      <div className="toolbar">
        <label className="muted small">Từ</label>
        <DateInput value={from} onChange={(e) => setFrom(e.target.value)} />
        <label className="muted small">đến</label>
        <DateInput value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      {err && <div className="error">{err}</div>}
      {!data ? (
        <div className="muted">Đang tải…</div>
      ) : !rows.length ? (
        <div className="card muted">Chưa có lần chốt ca nào trong khoảng này.</div>
      ) : (
        <>
          <div className="stats">
            <div className="card stat">
              <small>Tiền mặt bán</small>
              <b>{money(sum('cash_sales'))}</b>
            </div>
            <div className="card stat">
              <small>Chuyển khoản</small>
              <b>{money(sum('transfer'))}</b>
            </div>
            <div className="card stat">
              <small>App giao hàng</small>
              <b>{money(sum('delivery_app'))}</b>
            </div>
            <div className="card stat">
              <small>Ca lệch két</small>
              <b className={rows.some((c) => c.cash_diff) ? 'text-red' : 'text-green'}>{rows.filter((c) => c.cash_diff).length}</b>
            </div>
          </div>
          {rows.map((c) => {
            const [label, color] = SUB[c.status] || ['', ''];
            return (
              <Link key={c.id} to={'/thu-ngan?s=' + c.code} className="card closing-row">
                <div className="grow">
                  <b>{c.slot_name}</b>
                  <div className="muted small">
                    {c.branch_name} · {dateVN(c.date)} · {c.user_name || '—'} · gửi {c.submitted_at ? hhmm(c.submitted_at) : '—'}
                  </div>
                  <div className="small">
                    Tiền mặt {money(c.cash_sales)} · CK {money(c.transfer)} · Két cuối {money(c.closing_cash)}
                  </div>
                </div>
                <div className="closing-badges">
                  {label && <span className={'badge ' + color}>{label}</span>}
                  {c.mismatch && c.mismatch !== 'khop' && (
                    <span className="badge red">{mismatchLabel(c.mismatch, c.edit_count)}</span>
                  )}
                  {c.cash_diff == null ? null : c.cash_diff === 0 ? (
                    <span className="badge green">Két khớp</span>
                  ) : (
                    <span className="badge red">
                      <Icon name="exclamation-triangle-fill" /> Lệch {c.cash_diff > 0 ? '+' : ''}
                      {money(c.cash_diff)}
                    </span>
                  )}
                  {c.stock_match === 1 && <span className="badge green">Đồ khô khớp</span>}
                  {c.stock_match === 0 && <span className="badge red">Đồ khô lệch</span>}
                </div>
              </Link>
            );
          })}
        </>
      )}
    </>
  );
}
