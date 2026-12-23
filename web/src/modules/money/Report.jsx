// Lãi lỗ của 1 khoảng ngày, so với khoảng liền trước, kèm biểu đồ và món bán chạy
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { dateVN } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { useLoad, vnd, num, short, Loading, RangePicker, rangeOf } from '../../core/book.jsx';
import { ts, t } from '../../core/lang/index.js';
import { CHANNEL_LABEL, catLabel } from './labels.js';
import AlertSheet from './AlertSheet.jsx';

const pct = (part, whole) => (whole ? num((part / whole) * 100, 1) + '%' : '');
/** "tăng 12%" so với kỳ trước */
function change(now, before) {
  if (!before) return t('kỳ trước chưa có số');
  const p = ((now - before) / Math.abs(before)) * 100;
  return Math.abs(p) < 0.5 ? t('bằng kỳ trước') : p > 0 ? t`tăng ${num(p, 0)}% so với kỳ trước` : t`giảm ${num(-p, 0)}% so với kỳ trước`;
}

export default function Report({ branchId }) {
  const [range, setRange] = useState(() => rangeOf('month'));
  const [alerts, setAlerts] = useState(false);
  const { data, err, reload } = useLoad(`/money/report?branch_id=${branchId}&from=${range.from}&to=${range.to}`);
  const m = data?.now;
  return (
    <>
      <RangePicker range={range} onChange={setRange} />
      {!data ? <Loading err={err} /> : (
        <>
          <div className="figures">
            {[[t('Doanh thu'), m.revenue, data.before.revenue], [t('Lợi nhuận gộp'), m.gross, data.before.gross], [m.profit < 0 ? t('Lỗ') : t('Lãi'), m.profit, data.before.profit], [t('Tiền vào trừ tiền ra'), m.cash_in - m.cash_out, data.before.cash_in - data.before.cash_out]].map(([label, now, before]) => (
              <div key={label} className="card"><small>{label}</small><b className={now < 0 ? 'text-red' : ''}>{vnd(now)}</b><small>{change(now, before)}</small></div>
            ))}
          </div>

          <div className="money-cols">
            <section>
              <Chart series={data.series} />
              <h2 className="section">{t('Cách tính')}</h2>
              <div className="card pl">
                <Line label={t('Doanh thu bán hàng')} value={m.revenue} />
                <Line label={t('Trừ giá vốn')} value={-m.cogs} hint={pct(m.cogs, m.revenue) && t`${pct(m.cogs, m.revenue)} doanh thu`} />
                <Line sum label={t('Lợi nhuận gộp')} value={m.gross} />
                <Line label={t('Cộng thu khác')} value={m.income} />
                <Line label={t('Trừ chi phí')} value={-m.expense} />
                <Line label={t('Trừ hao hụt, hủy hàng')} value={-m.loss} />
                <Line label={t('Trừ lương theo giờ công')} value={-m.labor} hint={pct(m.labor, m.revenue) && t`${pct(m.labor, m.revenue)} doanh thu`} />
                <Line sum label={m.profit < 0 ? t('Lỗ') : t('Lãi')} value={m.profit} />
              </div>
              {m.no_dish > 0 && <div className="notice warn">{t`${vnd(m.no_dish)} doanh thu chỉ ghi tổng tiền, chưa có món, nên chưa trừ giá vốn. Lãi thật thấp hơn số trên.`}</div>}
              <p className="muted small">{t('Tiền nhập hàng không trừ thẳng vào lãi: nó thành hàng trong kho, bán món nào mới trừ vốn món đó. Tiền trả lương cũng vậy, lãi trừ theo giờ đã chấm công.')}</p>
            </section>

            <section>
              <h2 className="section first">{t('Cần để ý')} <button type="button" className="link" onClick={() => setAlerts(true)}>{t('Đặt mức nhắc')}</button></h2>
              <div className="card rows">
                {data.alerts.map((a) => <div key={a.key}><Icon name="exclamation-circle" /><span className="grow"><b>{ts(a.title)}</b><small>{a.body}</small></span></div>)}
                {!data.alerts.length && <div><Icon name="check-circle" /><span>{t('Chưa có gì cần để ý.')}</span></div>}
              </div>
              {data.dishes.length > 0 && (
                <>
                  <h2 className="section">{t('Món bán')}</h2>
                  <div className="card rows">
                    {data.dishes.slice(0, 10).map((d) => <div key={d.name}><span className="grow"><b>{d.name}</b><small>{t`${d.qty} phần, vốn ${vnd(d.cost)}`}</small></span><span className="amount">{vnd(d.revenue)}<small>{t`lãi gộp ${vnd(d.revenue - d.cost)}`}</small></span></div>)}
                  </div>
                </>
              )}
              {data.channels.length > 0 && <Shares title={t('Kênh bán')} rows={data.channels.map((c) => [CHANNEL_LABEL[c.channel], c.revenue])} whole={m.revenue} />}
              {data.expenses.length > 0 && <Shares title={t('Chi phí')} rows={data.expenses.map((e) => [catLabel(e.category), e.amount])} whole={m.expense} />}
              <h2 className="section">{t('Tiền và hàng')}</h2>
              <div className="card pl">
                <Line label={t('Tiền vào')} value={m.cash_in} />
                <Line label={t('Tiền ra')} value={-m.cash_out} hint={t`nhập hàng ${vnd(m.purchases)}, trả lương ${vnd(m.payroll)}`} />
                <Line label={<Link to="/so-ton-kho">{t('Giá trị hàng trong kho')}</Link>} value={data.stock_value} />
              </div>
            </section>
          </div>
        </>
      )}
      {alerts && <AlertSheet branchId={branchId} onClose={() => setAlerts(false)} onDone={() => { setAlerts(false); reload(); }} />}
    </>
  );
}

const Line = ({ label, value, hint, sum }) => <div className={sum ? 'sum' : ''}><span>{label}{hint && <small>{hint}</small>}</span><span>{vnd(value)}</span></div>;
const Shares = ({ title, rows, whole }) => (
  <>
    <h2 className="section">{title}</h2>
    <div className="card pl">{rows.map(([label, n]) => <div key={label}><span>{label}</span><span>{vnd(n)}<small>{pct(n, whole)}</small></span></div>)}</div>
  </>
);

/** Cột tiền thu và cột chi phí từng ngày (hoặc từng tháng nếu khoảng dài). Rê chuột hoặc chạm vào 1 ngày để xem số */
function Chart({ series }) {
  const [on, setOn] = useState(null);
  const top = Math.max(...series.map((s) => Math.max(s.revenue, s.cost)));
  if (top <= 0) return null;
  const unit = 10 ** Math.floor(Math.log10(top));
  const step = [0.25, 0.5, 1, 2.5].map((x) => x * unit).find((x) => top / x <= 4) || unit * 5;
  const max = Math.ceil(top / step) * step;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const name = (k) => (k.length === 7 ? k.split('-').reverse().join('/') : dateVN(k).slice(0, 5));
  const every = Math.ceil(series.length / 6);
  const s = on === null ? null : series[on];
  return (
    <div className="card chart-card">
      <div className="legend"><span><i className="c1" />{t('Tiền thu')}</span><span><i className="c2" />{t('Giá vốn, lương và chi phí')}</span></div>
      <div className="plot" onMouseLeave={() => setOn(null)}>
        {ticks.map((x) => <div key={x} className="plot-line" style={{ bottom: `${(x / max) * 100}%` }}><span>{short(x)}</span></div>)}
        <div className="plot-bars">
          {series.map((x, i) => (
            <button key={x.key} type="button" aria-label={t`${name(x.key)}: thu ${vnd(x.revenue)}, chi phí ${vnd(x.cost)}`} onMouseEnter={() => setOn(i)} onFocus={() => setOn(i)} onClick={() => setOn(i)}>
              <i className="c1" style={{ height: `${(Math.max(0, x.revenue) / max) * 100}%` }} />
              <i className="c2" style={{ height: `${(Math.max(0, x.cost) / max) * 100}%` }} />
            </button>
          ))}
        </div>
      </div>
      <div className="plot-x" aria-hidden="true">{series.map((x, i) => <span key={x.key}>{i % every === 0 ? name(x.key) : ''}</span>)}</div>
      <p className="plot-tip">{s ? t`${name(s.key)}: thu ${vnd(s.revenue)}, chi phí ${vnd(s.cost)}` : <span className="muted">{t('Chạm vào một cột để xem số.')}</span>}</p>
    </div>
  );
}
