// Sổ đồ khô trong phiếu chốt ca: ghi Nhập và Tồn cuối, app tự tính số đã bán
import { useMemo, useState } from 'react';
import { CountGroup, CountRow } from '../../stock/CountRow.jsx';
import CountFilter, { matchFilter } from '../../stock/CountFilter.jsx';
import { digits, toNum } from './fmt.js';
import { t, ts } from '../../../core/lang/index.js';

const soldOf = (it) => {
  const o = toNum(it.opening), a = toNum(it.actual);
  return o == null || a == null ? null : o + (toNum(it.imported) || 0) - a;
};
const counted = (it) => it.actual !== '' && it.actual != null;
const openingWrong = (it) => toNum(it.opening) != null && it.prev_actual != null && toNum(it.opening) !== it.prev_actual;

/** issues: lỗi từ máy chủ, dùng để tô đỏ đúng món và ghi lý do bên dưới */
export default function StockCards({ items, setItem, editable, lockedOpening, issues, match }) {
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const byItem = useMemo(() => {
    const m = {};
    for (const i of issues || []) if (i.kind === 'do_kho' && i.item_id) (m[i.item_id] ||= []).push(i);
    return m;
  }, [issues]);

  const rows = items.map((it) => {
    const sold = soldOf(it), wrongOpen = openingWrong(it), over = sold != null && sold < 0;
    const found = byItem[it.id] || [];
    const error = wrongOpen || over || found.some((i) => i.level === 'error');
    const hints = [];
    if (wrongOpen) hints.push({ text: t`Ca trước đếm còn ${it.prev_actual}` });
    if (over) hints.push({ text: t`Tồn cuối nhiều hơn tồn đầu + nhập (thừa ${-sold}). Quên ghi Nhập hay đếm sai?` });
    for (const i of found) if (!['dau_lech', 'thua'].includes(i.code)) hints.push({ text: ts(i.text).replace(it.name + ': ', ''), warn: i.level !== 'error' });
    return { it, sold, wrongOpen, over, error, hints, done: counted(it), bad: error || found.length > 0 };
  });
  const shown = rows.filter((r) => matchFilter(filter, q, { name: r.it.name, done: r.done, bad: r.bad }));
  const change = (id, k) => (v) => setItem(id, k, digits(v));

  return (
    <div className="dry-part">
      {items.length > 0 && <CountFilter total={items.length} done={rows.filter((r) => r.done).length} bad={rows.filter((r) => r.bad).length} filter={filter} setFilter={setFilter} q={q} setQ={setQ} />}
      <CountGroup title={t('Đồ khô')} used={t('Bán')}>
        {editable && <p className="muted small">{t('Ghi số Nhập (không có thì để trống) và Tồn cuối đếm được.')}</p>}
        {shown.map(({ it, ...r }) => (
          <CountRow
            key={it.id} name={it.name}
            opening={it.opening} imported={it.imported} closing={it.actual} used={r.sold} usedLabel={t('Bán')}
            edit={editable ? { opening: !lockedOpening(it) && change(it.id, 'opening'), imported: change(it.id, 'imported'), closing: change(it.id, 'actual') } : undefined}
            bad={{ opening: r.wrongOpen, used: r.over }}
            tone={r.error ? 'is-bad' : ''}
            hints={r.hints}
          />
        ))}
        {!shown.length && <p className="muted">{items.length ? t('Không có món nào ở mục này.') : t('Chưa có món nào. Quản lý thêm ở mục Đồ khô.')}</p>}
        {match != null && <div className={'verdict ' + (match ? 'good' : 'bad')}>{match ? t('Quản lý đối chiếu: đồ khô khớp') : t('Quản lý đối chiếu: đồ khô không khớp')}</div>}
      </CountGroup>
    </div>
  );
}
