import { useState } from 'react';
import { api, ROLE_LABEL } from '../../core/api.js';
import { useAuth } from '../../core/App.jsx';
import { ERR, Msg } from '../../core/Icon.jsx';
import { AvatarEditor } from '../../core/Avatar.jsx';

export default function Account() {
  const { user, setUser } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [msg, setMsg] = useState('');

  const save = async (e) => {
    e.preventDefault();
    setMsg('');
    try {
      await api('/auth/pin', { method: 'POST', body: { current, next } });
      setMsg('Đã đổi mã PIN.');
      setCurrent('');
      setNext('');
    } catch (e) {
      setMsg(ERR + e.message);
    }
  };

  const digits = (v) => v.replace(/\D/g, '').slice(0, 6);

  return (
    <div className="grid2">
      <div className="card">
        <AvatarEditor user={user} onChange={(nu) => setUser({ ...user, avatar: nu.avatar })} />
        <table className="kv">
          <tbody>
            <tr><td>Họ tên</td><td>{user.name}</td></tr>
            <tr><td>Đăng nhập</td><td>{user.phone}</td></tr>
            <tr><td>Gmail</td><td>{user.email || '—'}</td></tr>
            <tr><td>Vai trò</td><td>{user.roles.map((r) => ROLE_LABEL[r]).join(', ')}</td></tr>
            <tr><td>Phạm vi</td><td>{user.branch_name || 'Tất cả chi nhánh'}</td></tr>
          </tbody>
        </table>
      </div>
      <form className="card" onSubmit={save}>
        <h3>Đổi mã PIN</h3>
        <p className="muted">Mã PIN 4–6 số dùng để đăng nhập và gửi báo cáo.</p>
        <label>Mã PIN hiện tại</label>
        <input type="password" inputMode="numeric" value={current} onChange={(e) => setCurrent(digits(e.target.value))} />
        <label>Mã PIN mới</label>
        <input type="password" inputMode="numeric" value={next} onChange={(e) => setNext(digits(e.target.value))} />
        <Msg text={msg} />
        <button className="btn primary" disabled={current.length < 4 || next.length < 4}>
          Lưu mã PIN
        </button>
      </form>
    </div>
  );
}
