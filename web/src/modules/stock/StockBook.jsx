// Trang Sổ tồn bar / Sổ tồn quầy: tab Sổ theo ngày, Lịch sử, Danh mục món
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, dateVN } from '../../core/api.js';
import { useAuth, isManager, isAdmin } from '../../core/App.jsx';
import { Icon } from '../../core/Icon.jsx';
import { useBranch } from '../../core/branch.js';
import BranchPicker from '../../core/BranchPicker.jsx';
import { bookOn } from '../../core/books.js';
import BookOff from './BookOff.jsx';
import StockSheet from './StockSheet.jsx';
import StockItems from './StockItems.jsx';
import MonthExports from './MonthExports.jsx';
import './stock.css';
import DayNav from '../../core/DayNav.jsx';
import { t } from '../../core/lang/index.js';

const TABS = [['sheet', t('Ghi sổ')], ['history', t('Lịch sử')], ['items', t('Danh mục')]];
const META = {
  bar: { roles: ['barista'], who: t('pha chế'), path: '/so-ton-bar' },
  quay: { roles: ['barista', 'server', 'cashier'], who: t('nhân viên'), path: '/so-ton-quay' },
};

/** Kết quả 1 sổ trong danh sách: [màu nhãn, chữ] */
function resultOf(r) {
  if (r.status === 'draft') return ['red', t('Không gửi')];
  if (r.errors) return ['red', t`${r.errors} chỗ sai`];
  if (r.warns) return ['orange', t`${r.warns} cần xem`];
  return ['green', t('Khớp')];
}

function History({ book, branchId, manager, admin }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api(`/stock/${book}/history${branchId ? '?branch_id=' + branchId : ''}`).then((d) => setRows(d.sheets)).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [book, branchId]); // eslint-disable-line react-hooks/exhaustive-deps
  const remove = async (r) => {
    if (!confirm(t`Xóa hẳn sổ ngày ${dateVN(r.date)} (${r.branch_name})? Không khôi phục được.\nSổ ngày sau sẽ lấy tồn đầu từ sổ gần nhất còn lại.`)) return;
    try {
      await api('/stock/sheets/' + r.code, { method: 'DELETE' });
      load();
    } catch (e) {
      setErr(e.message);
    }
  };
  if (!rows) return err ? <div className="error">{err}</div> : <div className="muted">{t('Đang tải…')}</div>;
  return (
    <>
      {err && <div className="error">{err}</div>}
      <div className="book">
        <div className="book-main">
          {!rows.length && <div className="card muted">{t('Chưa có sổ nào trong 30 ngày qua.')}</div>}
          {rows.length > 0 && (
            <div className="card hist">
              {rows.map((r) => {
                const [tone, label] = resultOf(r);
                return (
                  <div key={r.code} className="hist-row">
                    <Link to={`${META[book].path}?s=${r.code}`} className="grow">
                      <b>{dateVN(r.date)}</b>
                      <small>{[admin && r.branch_name, r.user_name || t('Chưa ai ghi'), r.edit_count && t`sửa ${r.edit_count} lần`].filter(Boolean).join(' · ')}</small>
                    </Link>
                    {r.status === 'confirmed' && <span className="text-green" title={t('Quản lý đã xác nhận')}><Icon name="check2-circle" /></span>}
                    <span className={'badge ' + tone}>{label}</span>
                    <Link className="icon-btn" aria-label={t('Xem hoặc tải PDF')} title={t('Xem hoặc tải PDF')} to={`/so-ton/in/${r.code}`}><Icon name="file-earmark-pdf" /></Link>
                    {admin && <button className="icon-btn danger" aria-label={t('Xóa sổ này')} title={t('Xóa sổ này')} onClick={() => remove(r)}><Icon name="trash" /></button>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {manager && <aside className="book-side"><MonthExports admin={admin} branchId={branchId} onDone={load} /></aside>}
      </div>
    </>
  );
}

/** Trang Sổ tồn bar / Sổ tồn quầy */
export default function StockBook({ book }) {
  const { user } = useAuth();
  const manager = isManager(user);
  const [params, setParams] = useSearchParams();
  const code = params.get('s');
  const tab = params.get('tab') === 'items' && !manager ? 'sheet' : params.get('tab') || 'sheet';
  const [date, setDate] = useState('');
  const branch = useBranch({ one: true, book });
  const branchId = branch.id;
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const allowed = manager || META[book].roles.some((r) => user.roles.includes(r));

  const off = !code && !bookOn(user, book, branchId); // mở theo link thì máy chủ tự kiểm tra

  const load = useCallback(() => {
    if (!allowed || off || tab !== 'sheet' || (!code && isAdmin(user) && !branchId)) return;
    setErr('');
    const url = code ? `/stock/sheets/${code}` : `/stock/${book}/sheet?${new URLSearchParams({ ...(date && { date }), ...(branchId && { branch_id: branchId }) })}`;
    api(url)
      .then((d) => {
        setData(d);
        if (isAdmin(user) && d.sheet.branch_id !== branchId) branch.view(d.sheet.branch_id); // mở sổ chi nhánh khác từ link
        if (!date) setDate(d.sheet.date);
      })
      .catch((e) => setErr(e.message));
  }, [book, code, date, branchId, tab, allowed, off]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load]);

  if (!allowed) return <div className="card muted">{t('Sổ này dành cho')} {META[book].who} {t('và quản lý.')}</div>;

  return (
    <>
      {!off && (
        <div className="switch book-tabs">
          {TABS.map(([k, label]) => (k !== 'items' || manager) && (
            <button key={k} aria-pressed={tab === k} onClick={() => tab !== k && setParams(k === 'sheet' ? {} : { tab: k })}>{label}</button>
          ))}
        </div>
      )}
      <div className="book-tools">
        <BranchPicker branch={branch} onPick={() => setParams(tab === 'sheet' ? {} : { tab })} />
        {tab === 'sheet' && !off && <DayNav value={date} onChange={(d) => { setDate(d); setParams({}); }} />}
      </div>
      {err && <div className="error">{err}</div>}
      {off ? (
        <BookOff />
      ) : tab === 'history' ? (
        <History book={book} branchId={isAdmin(user) ? branchId : null} manager={manager} admin={isAdmin(user)} />
      ) : tab === 'items' ? (
        <StockItems book={book} branchId={branchId} />
      ) : !data ? (
        !err && <div className="muted">{t('Đang tải…')}</div>
      ) : (
        <StockSheet key={data.sheet.code} data={data} reload={load} manager={manager} />
      )}
    </>
  );
}
