// Trang Danh sách báo cáo: lọc theo ngày, trạng thái
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, todayVN } from '../../core/api.js';
import { slotTone } from './state.js';
import './lists.css';
import { useAuth, isAdmin } from '../../core/App.jsx';
import ReportTabs from './ReportTabs.jsx';
import SessionList from './SessionList.jsx';
import DateInput from '../../core/DateInput.jsx';
import { t } from '../../core/lang/index.js';

export default function Reports() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') || todayVN();
  const branch = params.get('branch') || '';
  const [branches, setBranches] = useState([]);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [tone, setTone] = useState(''); // lọc theo trạng thái, '' = tất cả

  useEffect(() => {
    if (isAdmin(user)) api('/branches').then((d) => setBranches(d.branches));
  }, [user]);

  useEffect(() => {
    setData(null);
    setErr('');
    setTone('');
    api(`/sessions?date=${date}${branch ? '&branch_id=' + branch : ''}`)
      .then(setData)
      .catch((e) => setErr(e.message));
  }, [date, branch]);

  const set = (k, v) => {
    const p = new URLSearchParams(params);
    v ? p.set(k, v) : p.delete(k);
    setParams(p);
  };

  const all = data?.sessions || [];
  const count = (t) => all.filter((s) => slotTone(s)[0] === t).length;
  const filters = [['open', t('Đang mở')], ['wait', t('Chờ duyệt')], ['bad', t('Bỏ lỡ, không đạt')], ['ok', t('Đạt')], ['later', t('Chưa mở')]].filter(([t]) => count(t));

  return (
    <>
      <ReportTabs />
      <div className="toolbar">
        <DateInput value={date} max={todayVN()} onChange={(e) => set('date', e.target.value)} />
        {isAdmin(user) && (
          <select value={branch} onChange={(e) => set('branch', e.target.value)}>
            <option value="">{t('Tất cả chi nhánh')}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {err && <div className="error">{err}</div>}
      {!data && !err && <div className="muted">{t('Đang tải…')}</div>}
      {data && !all.length && <div className="card muted">{t('Ngày này không có khung báo cáo nào.')}</div>}
      {filters.length > 1 && (
        <div className="days filter-row">
          {[['', t('Tất cả')], ...filters].map(([t, label]) => (
            <button key={t} className={'chip' + (tone === t ? ' on' : '')} aria-pressed={tone === t} onClick={() => setTone(t)}>
              {label} ({t ? count(t) : all.length})
            </button>
          ))}
        </div>
      )}
      {all.length > 0 && <SessionList sessions={tone ? all.filter((s) => slotTone(s)[0] === tone) : all} />}
    </>
  );
}
