// Trang Tài khoản: sửa thông tin cá nhân, đổi mật khẩu, liên kết Zalo với trợ lý AI
import { useState } from 'react';
import { api, ROLE_LABEL } from '../../core/api.js';
import { useAuth } from '../../core/App.jsx';
import { ERR, Msg, Icon } from '../../core/Icon.jsx';
import { AvatarEditor } from '../../core/Avatar.jsx';
import DateInput from '../../core/DateInput.jsx';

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
        <ProfileInfo user={user} setUser={setUser} />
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

const fmtBirthday = (d) => (d ? d.split('-').reverse().join('/') : '');

/** Thông tin cá nhân: nhân viên tự sửa họ tên, Gmail, ngày sinh, địa chỉ. SĐT, vai trò, chi nhánh do quản lý đổi. */
function ProfileInfo({ user, setUser }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const open = () => {
    setV({ name: user.name, email: user.email || '', birthday: user.birthday || '', address: user.address || '' });
    setMsg('');
    setEdit(true);
  };
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const d = await api('/auth/me', { method: 'PUT', body: v });
      setUser({ ...user, ...d.user });
      setEdit(false);
      setMsg('Đã lưu thông tin.');
    } catch (x) {
      setMsg(ERR + x.message);
    } finally {
      setBusy(false);
    }
  };

  if (edit) {
    return (
      <form className="me-form" onSubmit={save}>
        <label>Họ tên</label>
        <input value={v.name} maxLength={60} onChange={(e) => setV({ ...v, name: e.target.value })} autoFocus />
        <label>Gmail</label>
        <input type="email" inputMode="email" onInvalid={(e) => e.currentTarget.setCustomValidity('Gmail chưa đúng định dạng, vd ten@gmail.com')} onInput={(e) => e.currentTarget.setCustomValidity('')} placeholder="vd ten@gmail.com" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
        <label>Ngày sinh</label>
        <DateInput value={v.birthday} onChange={(e) => setV({ ...v, birthday: e.target.value })} />
        <label>Địa chỉ</label>
        <input value={v.address} maxLength={200} placeholder="vd 12 Lê Lợi, Quận 1" onChange={(e) => setV({ ...v, address: e.target.value })} />
        <Msg text={msg} />
        <div className="seg">
          <button className="btn primary" disabled={busy || !v.name.trim()}>{busy ? 'Đang lưu…' : 'Lưu thông tin'}</button>
          <button type="button" className="btn ghost" onClick={() => setEdit(false)}>Hủy</button>
        </div>
      </form>
    );
  }
  return (
    <>
      <table className="kv">
        <tbody>
          <tr><td>Họ tên</td><td>{user.name}</td></tr>
          <tr><td>Gmail</td><td>{user.email || <span className="muted">Chưa có</span>}</td></tr>
          <tr><td>Ngày sinh</td><td>{user.birthday ? fmtBirthday(user.birthday) : <span className="muted">Chưa có</span>}</td></tr>
          <tr><td>Địa chỉ</td><td>{user.address || <span className="muted">Chưa có</span>}</td></tr>
          <tr><td>Đăng nhập</td><td>{user.phone}</td></tr>
          <tr><td>Vai trò</td><td>{user.roles.map((r) => ROLE_LABEL[r]).join(', ')}</td></tr>
          <tr><td>Phạm vi</td><td>{user.branch_name || 'Tất cả chi nhánh'}</td></tr>
        </tbody>
      </table>
      <Msg text={msg} />
      <button className="btn primary me-edit" onClick={open}><Icon name="pencil" /> Sửa thông tin cá nhân</button>
      <div className="muted small">Số điện thoại, vai trò và chi nhánh do quản lý thay đổi.</div>
    </>
  );
}
