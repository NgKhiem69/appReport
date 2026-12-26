// Biểu đồ tròn: tiền đi đâu trong kỳ (giá vốn, lương, chi phí, hao hụt), kèm số và phần trăm
import { vnd, num } from '../../core/book.jsx';
import { t } from '../../core/lang/index.js';

const R = 60; // bán kính vòng, nét vẽ dày 26
const ROUND = 2 * Math.PI * R;

export default function CostRing({ now: m }) {
  // Hao hụt âm nghĩa là kiểm kê thừa hàng, không phải chi phí nên không vẽ
  const parts = [['p1', t('Giá vốn'), m.cogs], ['p2', t('Lương theo giờ công'), m.labor], ['p3', t('Chi phí'), m.expense], ['p4', t('Hao hụt, hủy hàng'), Math.max(0, m.loss)]];
  const total = parts.reduce((s, [, , n]) => s + n, 0);
  const shown = parts.filter(([, , n]) => n > 0);
  let from = 0;
  return (
    <div className="card chart-card">
      <h3>{t('Tỷ trọng chi phí')}</h3>
      {!total ? (
        <div className="cost-ring empty">
          <svg viewBox="0 0 160 160" aria-hidden="true"><circle cx="80" cy="80" r={R} /></svg>
          <div className="legend"><span><i />{t('Chưa có dữ liệu')}</span></div>
        </div>
      ) : (
        <div className="cost-ring">
          <svg viewBox="0 0 160 160" role="img" aria-label={shown.map(([, label, n]) => `${label} ${num((n / total) * 100, 1)}%`).join(', ')}>
            {shown.map(([color, label, n]) => {
              const len = (n / total) * ROUND;
              const at = from;
              from += len;
              const gap = shown.length > 1 ? Math.min(2, len / 2) : 0;
              return <circle key={color} className={color} cx="80" cy="80" r={R} strokeDasharray={`${len - gap} ${ROUND}`} strokeDashoffset={-at}><title>{`${label}: ${vnd(n)}`}</title></circle>;
            })}
          </svg>
          <div className="cost-list">
            {parts.map(([color, label, n]) => <div key={color}><i className={color} /><span className="grow">{label}<small>{num((n / total) * 100, 1)}%</small></span><b>{vnd(n)}</b></div>)}
          </div>
        </div>
      )}
    </div>
  );
}
