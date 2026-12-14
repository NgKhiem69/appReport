import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, dateVN, todayVN } from '../../core/api.js';
import { useAuth, isManager, isAdmin } from '../../core/App.jsx';
import { Icon } from '../../core/Icon.jsx';
import StockSheet from './StockSheet.jsx';
import StockItems from './StockItems.jsx';
import '../cash/cash.css';
import './stock.css';

const META = {
  bar: { role: 'barista', who: 'pha chế', path: '/so-ton-bar' },
  quay: { role: 'cashier', who: 'thu ngân', path: '/so-ton-quay' },
};

function History({ book }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    api(`/stock/${book}/history`).then((d) => setRows(d.sheets)).catch((e) => setErr(e.message));
  }, [book]);
  if (err) return <div className="error">{err}</div>;
  if (!rows) return <div className="muted">Đang tải…</div>;
  if (!rows.length) return <div className="card muted">Chưa có sổ nào trong 14 ngày qua.</div>;
  return (
    <div className="history">
      {rows.map((r) => (
        <Link key={r.code} to={`${META[book].path}?s=${r.code}`} className="card closing-row">
          <div className="grow">
            <b>{dateVN(r.date)}</b> <span className="muted">· {r.branch_name}</span>
            <div className="muted small">{r.user_name || 'Chưa ai nhập'}{r.edit_count ? ` · sửa ${r.edit_count} lần` : ''}</div>
          </div>
          {r.status === 'draft' ? (
            <span className="badge red">Không gửi</span>
          ) : r.errors ? (
            <span className="badge red">{r.errors} sai sót</span>
          ) : r.warns ? (
            <span className="badge orange">{r.warns} cần xem</span>
          ) : (
            <span className="badge green">Khớp</span>
          )}
          {r.status === 'confirmed' && <span className="badge green"><Icon name="check2" /></span>}
        </Link>
      ))}
    </div>
  );
}

/** Trang Sổ tồn bar / Sổ tồn quầy */
export default function StockBook({ book }) {
  const { user } = useAuth();
  const manager = isManager(user);
  const [params, setParams] = useSearchParams();
  const code = params.get('s');
  const tab = manager ? params.get('tab') || 'sheet' : 'sheet';
  const [date, setDate] = useState('');
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState(user.branch_id || '');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const allowed = manager || user.roles.includes(META[book].role);

  useEffect(() => {
    if (!isAdmin(user)) return;
    api('/branches').then((d) => {
      setBranches(d.branches);
      if (!branchId && d.branches[0]) setBranchId(d.branches[0].id);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(() => {
    if (!allowed || tab !== 'sheet') return;
    setErr('');
    const url = code ? `/stock/sheets/${code}` : `/stock/${book}/sheet?${new URLSearchParams({ ...(date && { date }), ...(branchId && { branch_id: branchId }) })}`;
    api(url)
      .then((d) => {
        setData(d);
        if (!date) setDate(d.sheet.date);
      })
      .catch((e) => setErr(e.message));
  }, [book, code, date, branchId, tab, allowed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load]);

  if (!allowed) return <div className="card muted">Sổ này dành cho {META[book].who} và quản lý.</div>;

  return (
    <>
      {manager && (
        <div className="tabs">
          <button className={tab === 'sheet' ? 'on' : ''} onClick={() => setParams({})}><Icon name="journal-text" /> Sổ theo ngày</button>
          <button className={tab === 'history' ? 'on' : ''} onClick={() => setParams({ tab: 'history' })}><Icon name="clock-history" /> Lịch sử</button>
          <button className={tab === 'items' ? 'on' : ''} onClick={() => setParams({ tab: 'items' })}><Icon name="list-ul" /> Danh mục món</button>
        </div>
      )}
      {(tab === 'sheet' || tab === 'items') && (
        <div className="toolbar">
          {branches.length > 1 && (
            <select value={branchId} onChange={(e) => { setBranchId(Number(e.target.value)); setParams(tab === 'items' ? { tab } : {}); }}>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          )}
          {tab === 'sheet' && (
            <input type="date" value={date} max={todayVN()} onChange={(e) => { setDate(e.target.value); setParams({}); }} />
          )}
        </div>
      )}
      {err && <div className="error">{err}</div>}
      {tab === 'history' ? (
        <History book={book} />
      ) : tab === 'items' ? (
        <StockItems book={book} branchId={branchId} />
      ) : !data ? (
        !err && <div className="muted">Đang tải…</div>
      ) : (
        <StockSheet key={data.sheet.code} data={data} reload={load} manager={manager} />
      )}
    </>
  );
}
