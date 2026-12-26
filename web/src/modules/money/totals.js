// Tải lãi lỗ của từng chi nhánh đang xem rồi cộng thành 1 bộ số cho trang Tổng quan
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../core/api.js';
import { useBookChanged } from '../../core/book.jsx';

export function useTotals(branches, { key, from, to }) {
  const [state, setState] = useState({ data: null, err: '' });
  const [again, setAgain] = useState(0);
  const ids = branches.map((b) => b.id).join();
  // Từ trước đến nay: nhiều chi nhánh thì cùng tính từ ngày sớm nhất, để các cột biểu đồ khớp nhau
  const days = key === 'all' ? 'all=' + (branches.length > 1 ? 'chung' : 'rieng') : `from=${from}&to=${to}`;
  useEffect(() => setState({ data: null, err: '' }), [ids, days]);
  useEffect(() => {
    if (!ids) return;
    let alive = true;
    Promise.all(ids.split(',').map((id) => api(`/money/report?branch_id=${id}&${days}`)))
      .then((list) => alive && setState({ data: addUp(list), err: '' }))
      .catch((e) => alive && setState({ data: null, err: e.message }));
    return () => { alive = false; };
  }, [ids, days, again]);
  const reload = useCallback(() => setAgain((n) => n + 1), []);
  useBookChanged(reload);
  return { ...state, reload };
}

/** Cộng mọi cột số của các dòng cùng tên (cùng ngày, cùng món, cùng kênh…) */
function merge(lists, name) {
  const rows = new Map();
  for (const row of lists.flat()) {
    const old = rows.get(row[name]);
    if (!old) rows.set(row[name], { ...row });
    else for (const k of Object.keys(row)) if (k !== name) old[k] += row[k];
  }
  return [...rows.values()];
}
const big = (k) => (a, b) => b[k] - a[k];

function addUp(list) {
  const sum = (k) => list.reduce((s, x) => s + x[k], 0);
  const all = (k) => list.map((x) => x[k]);
  const [now] = merge(all('now').map((x) => ({ ...x, id: 1 })), 'id');
  const [before] = merge(all('before').map((x) => ({ ...x, id: 1 })), 'id');
  return {
    now, before,
    series: merge(all('series'), 'key'),
    dishes: merge(all('dishes'), 'name').sort(big('revenue')),
    channels: merge(all('channels'), 'channel').sort(big('revenue')),
    expenses: merge(all('expenses'), 'category').sort(big('amount')),
    funds: Object.fromEntries(merge(all('funds'), 'kind').map((f) => [f.kind, f.balance])),
    stock: sum('stock_value'), payable: sum('payable'), goal: sum('goal'),
  };
}
