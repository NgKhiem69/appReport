// Phần tiền của trang Tổng quan (chỉ quản trị): các ô số theo kỳ, biểu đồ, điều cần để ý. Nhiều chi nhánh thì cộng lại
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import { vnd, num, Loading, RangePicker, rangeOf } from '../../../core/book.jsx';
import Chart from '../../money/Chart.jsx';
import { t, ts } from '../../../core/lang/index.js';

/** Tải lãi lỗ và số dư quỹ của từng chi nhánh rồi cộng thành 1 bộ số */
function useMoney(branches, { from, to }) {
  const [state, setState] = useState({ data: null, err: '' });
  const ids = branches.map((b) => b.id).join();
  useEffect(() => {
    if (!ids) return;
    let alive = true;
    setState({ data: null, err: '' });
    Promise.all(branches.map(async (b) => {
      const [report, { funds }] = await Promise.all([api(`/money/report?branch_id=${b.id}&from=${from}&to=${to}`), api('/money/funds?branch_id=' + b.id)]);
      return { ...report, funds, branch: b };
    }))
      .then((list) => alive && setState({ data: addUp(list), err: '' }))
      .catch((e) => alive && setState({ data: null, err: e.message }));
    return () => { alive = false; };
  }, [ids, from, to]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

function addUp(list) {
  const sum = (f) => list.reduce((s, x) => s + f(x), 0);
  const fund = (kind) => sum((x) => x.funds.find((f) => f.kind === kind)?.balance || 0);
  return {
    now: Object.fromEntries(Object.keys(list[0].now).map((k) => [k, sum((x) => x.now[k])])),
    series: list[0].series.map((p, i) => ({ key: p.key, revenue: sum((x) => x.series[i].revenue), cost: sum((x) => x.series[i].cost) })),
    stock: sum((x) => x.stock_value),
    cash: fund('cash'),
    bank: fund('bank'),
    funds: sum((x) => x.funds.reduce((s, f) => s + f.balance, 0)),
    alerts: list.flatMap((x) => x.alerts.map((a) => ({ ...a, id: a.key + x.branch.id, place: list.length > 1 ? x.branch.name : '' }))),
  };
}

const Figure = ({ to, icon, label, value, note, tone = '' }) => (
  <Link to={to} className="card figure">
    <small><Icon name={icon} /> {label}</small>
    <b className={tone}>{vnd(value)}</b>
    <small>{note}</small>
  </Link>
);

export default function MoneyToday({ branches }) {
  const [range, setRange] = useState(() => rangeOf('today'));
  const { data, err } = useMoney(branches, range);
  const m = data?.now;
  const share = (n) => (m.revenue ? t`${num((n / m.revenue) * 100, 1)}% doanh thu` : t('chưa có doanh thu'));
  const empty = data && branches.length === 1 && !m.revenue && !m.income && !m.expense && !m.purchases && !m.labor;
  return (
    <section>
      <RangePicker range={range} onChange={setRange} />
      {!data ? <Loading err={err} /> : (
        <>
          {empty && <p className="page-hint muted">{t('Kỳ này chưa ghi khoản nào. Bấm Bán hàng hoặc Chi phí để ghi khoản đầu tiên.')}</p>}
          <div className="figures home-figures">
            <Figure to="/thu-chi" icon="graph-up-arrow" label={t('Doanh thu')} value={m.revenue} note={t('tiền bán hàng')} />
            <Figure to="/mon" icon="pie-chart" label={t('Giá vốn')} value={m.cogs} note={share(m.cogs)} />
            <Figure to="/tai-chinh" icon="award" label={t('Lợi nhuận gộp')} value={m.gross} note={t('doanh thu trừ giá vốn')} tone={m.gross < 0 ? 'text-red' : ''} />
            <Figure to="/tai-chinh" icon="activity" label={m.profit < 0 ? t('Lỗ') : t('Lãi')} value={m.profit} note={t('sau chi phí, hao hụt, lương')} tone={m.profit < 0 ? 'text-red' : m.profit > 0 ? 'text-green' : ''} />
            <Figure to="/thu-chi" icon="receipt" label={t('Chi phí')} value={m.expense} note={t('không gồm nhập hàng')} />
            <Figure to="/cham-cong?muc=thang" icon="people" label={t('Lương theo giờ công')} value={m.labor} note={t`đã trả ${vnd(m.payroll)}`} />
            <Figure to="/so-ton-kho?muc=lich-su" icon="truck" label={t('Tiền nhập hàng')} value={m.purchases} note={t('thành hàng trong kho')} />
            <Figure to="/so-ton-kho" icon="box-seam" label={t('Hàng trong kho')} value={data.stock} note={t('giá trị lúc này')} />
            <Figure to="/quy" icon="cash-stack" label={t('Tiền mặt tại quầy')} value={data.cash} note={t('số dư lúc này')} tone={data.cash < 0 ? 'text-red' : ''} />
            <Figure to="/quy" icon="bank" label={t('Ngân hàng')} value={data.bank} note={t`tổng 4 quỹ ${vnd(data.funds)}`} tone={data.bank < 0 ? 'text-red' : ''} />
          </div>
          {data.series.length > 1 && <Chart series={data.series} />}
          <Alerts alerts={data.alerts} />
        </>
      )}
    </section>
  );
}

const ALERT_PAGE = { low: '/so-ton-kho', expiry: '/so-ton-kho', cash: '/quy', debt: '/quy?muc=cong-no' };
/** Danh sách việc cần để ý, bấm vào thì mở đúng trang. Quản lý chỉ có phần kho */
export function Alerts({ alerts }) {
  if (!alerts.length) return null;
  return (
    <>
      <h2 className="section">{t('Cần để ý')}</h2>
      <div className="card rows alert-rows">
        {alerts.map((a) => (
          <Link key={a.id || a.key} to={ALERT_PAGE[a.key] || '/tai-chinh'}>
            <Icon name="exclamation-circle" /><span className="grow"><b>{ts(a.title)}</b><small>{[a.place, a.body].filter(Boolean).join(': ')}</small></span><Icon name="chevron-right" />
          </Link>
        ))}
      </div>
    </>
  );
}
