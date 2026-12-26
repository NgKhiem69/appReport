// Lãi lỗ của 1 khoảng ngày: các ô số so với khoảng liền trước, biểu đồ, cách tính, món bán chạy
import { useState } from 'react';
import { Icon } from '../../core/Icon.jsx';
import { useLoad, vnd, num, Loading, RangePicker, rangeOf } from '../../core/book.jsx';
import { ts, t } from '../../core/lang/index.js';
import { CHANNEL_LABEL, catLabel } from './labels.js';
import AlertSheet from './AlertSheet.jsx';
import Chart, { CASH_FLOW } from './Chart.jsx';
import CostRing from './CostRing.jsx';
import Figures from './Figures.jsx';

const pct = (part, whole) => (whole ? num((part / whole) * 100, 1) + '%' : '');

export default function Report({ branchId }) {
  const [range, setRange] = useState(() => rangeOf('month'));
  const [alerts, setAlerts] = useState(false);
  const { data, err, reload } = useLoad(`/money/report?branch_id=${branchId}&${range.key === 'all' ? 'all=1' : `from=${range.from}&to=${range.to}`}`);
  const m = data?.now;
  return (
    <>
      <RangePicker long range={range} onChange={setRange} />
      {!data ? <Loading err={err} /> : (
        <>
          <Figures money={{ ...data, stock: data.stock_value, funds: Object.fromEntries(data.funds.map((f) => [f.kind, f.balance])) }} />
          <div className="chart-cols">
            <Chart title={t('Tiền thu và chi phí')} series={data.series} />
            <CostRing now={m} />
          </div>
          <Chart title={t('Tiền thật vào và ra')} series={data.series} bars={CASH_FLOW}>
            <div className="flow-sum">
              {[[t('Tiền vào'), m.cash_in], [t('Tiền ra'), m.cash_out], [t('Vào trừ ra'), m.cash_in - m.cash_out]].map(([label, n]) => <span key={label}><small>{label}</small><b className={n < 0 ? 'text-red' : ''}>{vnd(n)}</b></span>)}
            </div>
          </Chart>

          <div className="money-cols">
            <section>
              <h2 className="section first">{t('Cách tính')}</h2>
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
