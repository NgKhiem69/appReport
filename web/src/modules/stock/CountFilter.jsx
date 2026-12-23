// Thanh tiến độ + lọc món (tất cả / chưa ghi / cần xem) + tìm theo tên
import { t } from '../../core/lang/index.js';
export default function CountFilter({ total, done, bad, filter, setFilter, q, setQ }) {
  const chips = [['all', t('Tất cả')], ['todo', t`Chưa ghi (${total - done})`], ['bad', t`Cần xem (${bad})`]];
  return (
    <div className="ct-filter">
      <div className="progress">
        <div className="bar"><span style={{ width: (total ? (done / total) * 100 : 0) + '%' }} /></div>
        <small>{t('Đã ghi')} <b>{done}/{total}</b> {t('món')}</small>
      </div>
      <div className="days">
        {chips.map(([k, label]) => (
          <button key={k} type="button" className={'chip' + (filter === k ? ' on' : '') + (k === 'bad' && bad ? ' alert' : '')} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
        ))}
        {total > 8 && <input type="search" className="ct-search" placeholder={t('Tìm món')} aria-label={t('Tìm món')} value={q} onChange={(e) => setQ(e.target.value)} />}
      </div>
    </div>
  );
}

/** Món có hiện ra với bộ lọc đang chọn không */
export const matchFilter = (filter, q, { name, done, bad }) =>
  (filter === 'all' || (filter === 'todo' && !done) || (filter === 'bad' && bad)) && name.toLowerCase().includes(q.trim().toLowerCase());
