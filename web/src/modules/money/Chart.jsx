// Biểu đồ 2 cột theo ngày hoặc tháng: tiền thu với chi phí, hoặc tiền vào với tiền ra. Dùng ở Tổng quan
import { useState } from 'react';
import { dateVN } from '../../core/api.js';
import { vnd, short } from '../../core/book.jsx';
import { t } from '../../core/lang/index.js';

const INCOME_COST = [['revenue', t('Tiền thu')], ['cost', t('Giá vốn, lương và chi phí')]];
export const CASH_FLOW = [['cash_in', t('Tiền vào')], ['cash_out', t('Tiền ra')]];

/** bars = 2 cột [[tên trường trong series, nhãn]]. Rê chuột hoặc chạm vào 1 ngày để xem số */
export default function Chart({ series, title, bars = INCOME_COST, children }) {
  const [[a, nameA], [b, nameB]] = bars;
  const [on, setOn] = useState(null);
  const biggest = Math.max(...series.map((s) => Math.max(s[a], s[b])));
  const empty = biggest <= 0;
  const top = empty ? 1e6 : biggest; // chưa có số: vẫn vẽ khung trống với trục 0 – 1 triệu
  const unit = 10 ** Math.floor(Math.log10(top));
  const step = [0.25, 0.5, 1, 2.5].map((x) => x * unit).find((x) => top / x <= 4) || unit * 5;
  const max = Math.ceil(top / step) * step;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const name = (k) => (k.length === 7 ? k.split('-').reverse().join('/') : dateVN(k).slice(0, 5));
  const every = Math.ceil(series.length / 6);
  const tell = (x) => `${name(x.key)}: ${nameA.toLowerCase()} ${vnd(x[a])}, ${nameB.toLowerCase()} ${vnd(x[b])}`;
  const s = on === null ? null : series[on];
  return (
    <div className="card chart-card">
      {title && <h3>{title}</h3>}
      <div className="legend"><span><i className="c1" />{nameA}</span><span><i className="c2" />{nameB}</span></div>
      <div className="plot" onMouseLeave={() => setOn(null)}>
        {ticks.map((x) => <div key={x} className="plot-line" style={{ bottom: `${(x / max) * 100}%` }}><span>{short(x)}</span></div>)}
        <div className="plot-bars">
          {series.map((x, i) => (
            <button key={x.key} type="button" aria-label={tell(x)} onMouseEnter={() => setOn(i)} onFocus={() => setOn(i)} onClick={() => setOn(i)}>
              <i className="c1" style={{ height: `${(Math.max(0, x[a]) / max) * 100}%` }} />
              <i className="c2" style={{ height: `${(Math.max(0, x[b]) / max) * 100}%` }} />
            </button>
          ))}
        </div>
      </div>
      <div className="plot-x" aria-hidden="true">{series.map((x, i) => <span key={x.key}>{i % every === 0 ? name(x.key) : ''}</span>)}</div>
      <p className="plot-tip">{s ? tell(s) : <span className="muted">{empty ? t('Chưa có dữ liệu') : t('Chạm vào một cột để xem số.')}</span>}</p>
      {children}
    </div>
  );
}
