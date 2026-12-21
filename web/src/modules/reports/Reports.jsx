// Trang Danh sách báo cáo: lọc theo ngày, trạng thái
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, todayVN } from '../../core/api.js';
import { useAuth, isAdmin } from '../../core/App.jsx';
import SessionList from './SessionList.jsx';
import DateInput from '../../core/DateInput.jsx';

export default function Reports() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') || todayVN();
  const branch = params.get('branch') || '';
  const [branches, setBranches] = useState([]);
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (isAdmin(user)) api('/branches').then((d) => setBranches(d.branches));
  }, [user]);

  useEffect(() => {
    setData(null);
    api(`/sessions?date=${date}${branch ? '&branch_id=' + branch : ''}`)
      .then(setData)
      .catch((e) => setErr(e.message));
  }, [date, branch]);

  const set = (k, v) => {
    const p = new URLSearchParams(params);
    v ? p.set(k, v) : p.delete(k);
    setParams(p);
  };

  return (
    <>
      <div className="toolbar">
        <DateInput value={date} max={todayVN()} onChange={(e) => set('date', e.target.value)} />
        {isAdmin(user) && (
          <select value={branch} onChange={(e) => set('branch', e.target.value)}>
            <option value="">Tất cả chi nhánh</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {err && <div className="error">{err}</div>}
      {!data ? <div className="muted">Đang tải…</div> : <SessionList sessions={data.sessions} showBranch={!user.branch_id} />}
    </>
  );
}
