import { useState } from 'react';
import { Icon } from '../../../core/Icon.jsx';
import { digits, toNum } from './fmt.js';

export const soldOf = (it) => {
  const o = toNum(it.opening), a = toNum(it.actual);
  return o == null || a == null ? null : o + (toNum(it.imported) || 0) - a;
};
const counted = (it) => it.actual !== '' && it.actual != null;

function Num({ value, onChange, label }) {
  return (
    <input className="sc-num" inputMode="numeric" aria-label={label} placeholder="–" value={value ?? ''} onChange={(e) => onChange(digits(e.target.value))} />
  );
}

/** Sổ đồ khô dạng thẻ: mỗi món 1 thẻ, tồn đầu → +nhập → đếm thực tế → tự ra đã bán */
export default function StockCards({ items, setItem, editable, lockedOpening }) {
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const done = items.filter(counted).length;
  const bad = items.filter((it) => (soldOf(it) ?? 0) < 0);
  const shown = items.filter(
    (it) =>
      (filter === 'all' || (filter === 'todo' && !counted(it)) || (filter === 'bad' && (soldOf(it) ?? 0) < 0)) &&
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
        <button type="button" className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>
          Tất cả
        </button>
        <button type="button" className={filter === 'todo' ? 'on' : ''} onClick={() => setFilter('todo')}>
          Chưa đếm ({items.length - done})
        </button>
        <button type="button" className={(filter === 'bad' ? 'on ' : '') + (bad.length ? 'warn' : '')} onClick={() => setFilter('bad')}>
          Có lệch ({bad.length})
        </button>
        {items.length > 8 && <input className="sc-search" placeholder="Tìm món…" value={q} onChange={(e) => setQ(e.target.value)} />}
      </div>

      <div className="sc-list">
        {shown.map((it) => {
          const s = soldOf(it);
          const lockO = lockedOpening(it);
          return (
            <div key={it.id} className={'sc' + (s != null && s < 0 ? ' bad' : counted(it) ? ' counted' : '')}>
              <div className="sc-name">
                <b>{it.name}</b>
                {s != null && (
                  <span className={'sold-chip' + (s < 0 ? ' bad' : '')}>{s < 0 ? `Thừa ${-s}` : `Đã bán ${s}`}</span>
                )}
              </div>
              <div className="sc-cols">
                <div>
                  <small>Tồn đầu</small>
                  {editable && !lockO ? <Num label="Tồn đầu" value={it.opening} onChange={(v) => setItem(it.id, 'opening', v)} /> : <b>{it.opening ?? '–'}</b>}
                </div>
                <span className="sc-op">+</span>
                <div>
                  <small>Nhập trong ca</small>
                  {editable ? (
                    <span className="stepper">
                      <button type="button" onClick={() => setItem(it.id, 'imported', String(Math.max(0, (toNum(it.imported) || 0) - 1) || ''))} aria-label="Bớt">
                        <Icon name="dash" />
                      </button>
                      <Num label="Nhập trong ca" value={it.imported} onChange={(v) => setItem(it.id, 'imported', v)} />
                      <button type="button" onClick={() => setItem(it.id, 'imported', String((toNum(it.imported) || 0) + 1))} aria-label="Thêm">
                        <Icon name="plus" />
                      </button>
                    </span>
                  ) : (
                    <b>{it.imported || 0}</b>
                  )}
                </div>
                <span className="sc-op">→</span>
                <div>
                  <small>Thực tế</small>
                  {editable ? <Num label="Đếm thực tế" value={it.actual} onChange={(v) => setItem(it.id, 'actual', v)} /> : <b>{it.actual ?? '–'}</b>}
                </div>
              </div>
            </div>
          );
        })}
        {!shown.length && <div className="muted small">{items.length ? 'Không có món nào ở mục này.' : 'Chưa có món nào. Quản lý thêm trong “Khung & ảnh mẫu” → Sổ đồ khô.'}</div>}
      </div>
    </div>
  );
}
