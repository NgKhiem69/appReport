// Biểu đồ cột: tiền thu và chi phí theo ngày hoặc tháng. Dùng ở Tổng quan và Lãi lỗ
import { useState } from 'react';
import { dateVN } from '../../core/api.js';
import { vnd, short } from '../../core/book.jsx';
import { t } from '../../core/lang/index.js';

/** Cột tiền thu và cột chi phí từng ngày (hoặc từng tháng nếu khoảng dài). Rê chuột hoặc chạm vào 1 ngày để xem số */
export default function Chart({ series }) {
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
