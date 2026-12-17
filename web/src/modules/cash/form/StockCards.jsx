// Sổ đồ khô trong form chốt ca: tồn đầu + nhập − bán = tồn cuối, báo lỗi từng món
import { useMemo, useState } from 'react';
import { Icon } from '../../../core/Icon.jsx';
import { digits, toNum } from './fmt.js';
import '../../stock/stock.css';

export const soldOf = (it) => {
  const o = toNum(it.opening), a = toNum(it.actual);
  return o == null || a == null ? null : o + (toNum(it.imported) || 0) - a;
};
const counted = (it) => it.actual !== '' && it.actual != null;
const openingWrong = (it) => toNum(it.opening) != null && it.prev_actual != null && toNum(it.opening) !== it.prev_actual;

function Num({ value, onChange, label, bad, editable, placeholder = '–' }) {
  if (!editable) return <b className={'ln-val' + (bad ? ' bad' : '')}>{value === '' || value == null ? '–' : value}</b>;
  return (
    <input
      className={'ln-num' + (bad ? ' bad' : '')}
      inputMode="numeric"
      aria-label={label}
      placeholder={placeholder}
      value={value ?? ''}
      onChange={(e) => onChange(digits(e.target.value))}
    />
  );
}

/**
 * Sổ đồ khô – cùng kiểu sổ tồn quầy: Tồn đầu (lấy từ ca trước) + Nhập − Bán (tự tính) = Tồn cuối (đếm thực tế).
 * issues: lỗi từ server (để tô đỏ / vàng đúng món và ghi lý do dưới món).
 */
export default function StockCards({ items, setItem, editable, lockedOpening, issues = [] }) {
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const byItem = useMemo(() => {
    const m = {};
    for (const i of issues || []) if (i.kind === 'do_kho' && i.item_id) (m[i.item_id] ||= []).push(i);
    return m;
  }, [issues]);
  const isBad = (it) => (soldOf(it) ?? 0) < 0 || openingWrong(it) || byItem[it.id]?.some((i) => i.level === 'error');
  const done = items.filter(counted).length;
  const bad = items.filter((it) => isBad(it) || byItem[it.id]);
  const shown = items.filter(
    (it) =>
      (filter === 'all' || (filter === 'todo' && !counted(it)) || (filter === 'bad' && (isBad(it) || byItem[it.id]))) &&
      (!q || it.name.toLowerCase().includes(q.toLowerCase())),
  );

  return (
    <div className="stock">
      <div className="progress">
        <div className="bar">
          <span style={{ width: (items.length ? (done / items.length) * 100 : 0) + '%' }} />
        </div>
        <small>
          Đã đếm <b>{done}/{items.length}</b> món
        </small>
      </div>
      <div className="chips">
        <button type="button" className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>Tất cả</button>
        <button type="button" className={filter === 'todo' ? 'on' : ''} onClick={() => setFilter('todo')}>Chưa đếm ({items.length - done})</button>
        <button type="button" className={(filter === 'bad' ? 'on ' : '') + (bad.length ? 'warn' : '')} onClick={() => setFilter('bad')}>
          Sai / cần xem ({bad.length})
        </button>
        {items.length > 8 && <input className="sc-search" placeholder="Tìm món…" value={q} onChange={(e) => setQ(e.target.value)} />}
      </div>
      {editable && <div className="muted small dry-how">Chỉ cần ghi <b>Nhập</b> (không có thì để trống) và <b>Tồn cuối</b> đếm thực tế – app tự tính số đã bán.</div>}

      <div className="ln-list">
        {shown.map((it) => {
          const s = soldOf(it);
          const oBad = openingWrong(it);
          const sBad = s != null && s < 0;
          const extra = (byItem[it.id] || []).filter((i) => !['dau_lech', 'thua'].includes(i.code));
          const warnOnly = !isBad(it) && extra.length > 0;
          return (
            <div key={it.id} className={'ln' + (isBad(it) ? ' bad' : warnOnly ? ' warn' : counted(it) ? ' done' : '')}>
              <div className="ln-name">
                <b>{it.name}</b>
              </div>
              <div className="ln-cols">
                <label>
                  <small>Tồn đầu</small>
                  <Num label="Tồn đầu" value={it.opening} bad={oBad} editable={editable && !lockedOpening(it)} onChange={(v) => setItem(it.id, 'opening', v)} />
                </label>
                <span className="ln-op">+</span>
                <label>
                  <small>Nhập</small>
                  <Num label="Nhập trong ca" value={it.imported} editable={editable} placeholder="0" onChange={(v) => setItem(it.id, 'imported', v)} />
                </label>
                <span className="ln-op">−</span>
                <label className="ln-auto">
                  <small>Bán (tự tính)</small>
                  <b className={'ln-val' + (sBad ? ' bad' : '')}>{s ?? '–'}</b>
                </label>
                <span className="ln-op">=</span>
                <label>
                  <small>Tồn cuối</small>
                  <Num label="Tồn cuối đếm thực tế" value={it.actual} bad={sBad} editable={editable} onChange={(v) => setItem(it.id, 'actual', v)} />
                </label>
              </div>
              {(oBad || sBad || extra.length > 0) && (
                <div className={'ln-hint' + (warnOnly ? ' warn' : '')}>
                  {oBad && <span><Icon name="exclamation-circle" /> Ca trước đếm còn <b>{it.prev_actual}</b></span>}
                  {sBad && <span><Icon name="exclamation-circle" /> Tồn cuối nhiều hơn tồn đầu + nhập (thừa {-s}) – quên ghi Nhập hoặc đếm sai?</span>}
                  {extra.map((i, k) => <span key={k}><Icon name="exclamation-triangle" /> {i.text.replace(it.name + ': ', '')}</span>)}
                </div>
              )}
            </div>
          );
        })}
        {!shown.length && <div className="muted small">{items.length ? 'Không có món nào ở mục này.' : 'Chưa có món nào. Quản lý thêm trong “Thu ngân” → Sổ đồ khô.'}</div>}
      </div>
    </div>
  );
}
