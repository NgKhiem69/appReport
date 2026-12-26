// Phần tiền của trang Tổng quan (chỉ quản trị): các ô số theo kỳ, biểu đồ, điều cần để ý. Nhiều chi nhánh thì cộng lại
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import { Loading, RangePicker, rangeOf, useBookChanged } from '../../../core/book.jsx';
import Chart from '../../money/Chart.jsx';
import Figures from '../../money/Figures.jsx';
import { t, ts } from '../../../core/lang/index.js';

/** Tải lãi lỗ của từng chi nhánh rồi cộng thành 1 bộ số */
function useMoney(branches, { from, to }) {
  const [state, setState] = useState({ data: null, err: '' });
  const [again, setAgain] = useState(0);
  const ids = branches.map((b) => b.id).join();
  useEffect(() => {
    if (!ids) return;
    let alive = true;
    setState({ data: null, err: '' });
    Promise.all(branches.map(async (b) => {
      const report = await api(`/money/report?branch_id=${b.id}&from=${from}&to=${to}`);
      return { ...report, branch: b };
    }))
      .then((list) => alive && setState({ data: addUp(list), err: '' }))
      .catch((e) => alive && setState({ data: null, err: e.message }));
    return () => { alive = false; };
  }, [ids, from, to, again]); // eslint-disable-line react-hooks/exhaustive-deps
  useBookChanged(useCallback(() => setAgain((n) => n + 1), []));
  return state;
}

function addUp(list) {
  const sum = (f) => list.reduce((s, x) => s + f(x), 0);
  const fund = (kind) => sum((x) => x.funds.find((f) => f.kind === kind)?.balance || 0);
  return {
    now: Object.fromEntries(Object.keys(list[0].now).map((k) => [k, sum((x) => x.now[k])])),
    series: list[0].series.map((p, i) => ({ key: p.key, revenue: sum((x) => x.series[i].revenue), cost: sum((x) => x.series[i].cost) })),
    stock: sum((x) => x.stock_value),
    funds: Object.fromEntries(['cash', 'bank', 'pos', 'app'].map((k) => [k, fund(k)])),
    payable: sum((x) => x.payable),
    goal: sum((x) => x.goal),
    alerts: list.flatMap((x) => x.alerts.map((a) => ({ ...a, id: a.key + x.branch.id, place: list.length > 1 ? x.branch.name : '' }))),
  };
}

export default function MoneyToday({ branches }) {
  const [range, setRange] = useState(() => rangeOf('today'));
  const { data, err } = useMoney(branches, range);
  return (
    <section>
      <RangePicker range={range} onChange={setRange} />
      {!data ? <Loading err={err} /> : (
        <>
          <Figures money={data} />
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
