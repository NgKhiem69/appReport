// Trang Việc hôm nay: các khung đang mở và hạn còn lại của người đăng nhập
import { useEffect, useState } from 'react';
import { api, dateVN, todayVN } from '../../core/api.js';
import { useAuth, isManager } from '../../core/App.jsx';
import SessionList from './SessionList.jsx';

export default function Today() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    const load = () =>
      api('/sessions?mine=1&date=' + todayVN())
        .then(setData)
        .catch((e) => setErr(e.message));
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, []);

  if (err) return <div className="error">{err}</div>;
  if (!data) return <div className="muted">Đang tải…</div>;

  const list = data.sessions;
  const open = list.filter((s) => ['dang_mo', 'tre'].includes(s.state) && (!s.sub_status || s.sub_status === 'draft' || s.sub_status === 'rejected'));
  const done = list.filter((s) => s.sub_status === 'approved').length;
  const waiting = list.filter((s) => s.sub_status === 'pending').length;

  return (
    <>
      <div className="stats">
        <div className="card stat">
          <small>Ngày</small>
          <b>{dateVN(data.date)}</b>
        </div>
        <div className="card stat">
          <small>Cần làm ngay</small>
          <b className={open.length ? 'text-orange' : ''}>{open.length}</b>
        </div>
        <div className="card stat">
          <small>Chờ duyệt</small>
          <b>{waiting}</b>
        </div>
        <div className="card stat">
          <small>Đạt</small>
          <b className="text-green">
            {done}/{list.length}
          </b>
        </div>
      </div>
      {open.length > 0 && (
        <>
          <h2 className="section">Đang mở – cần gửi</h2>
          <SessionList sessions={open} showBranch={!user.branch_id} />
        </>
      )}
      <h2 className="section">{isManager(user) ? 'Tất cả khung hôm nay' : 'Khung của bạn hôm nay'}</h2>
      <SessionList sessions={list} showBranch={!user.branch_id} />
    </>
  );
}
