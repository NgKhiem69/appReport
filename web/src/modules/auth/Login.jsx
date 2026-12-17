// Trang đăng nhập bằng số điện thoại + mật khẩu
import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../core/api.js';
import { useAuth } from '../../core/App.jsx';

export default function Login() {
  const { user, login } = useAuth();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [phone, setPhone] = useState(localStorage.getItem('sr_phone') || '');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const next = params.get('next') || '/';
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/';

  if (user) return <Navigate to={safeNext} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const d = await api('/auth/login', { method: 'POST', body: { phone, pin } });
      localStorage.setItem('sr_phone', phone);
      login(d.token, d.user);
      nav(safeNext, { replace: true });
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <form className="card login-card" onSubmit={submit}>
        <div className="login-brand">
          <img src="/logo-full.png" alt="Heritage Group" />
          <b>Heritage Quản trị</b>
        </div>
        <p className="muted">Đăng nhập bằng số điện thoại</p>
        <label>Số điện thoại</label>
        <input inputMode="tel" autoComplete="username" value={phone} onChange={(e) => setPhone(e.target.value.trim())} />
        <label>Mật khẩu (4 số cuối số điện thoại)</label>
        <input
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          maxLength={6}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
        />
        {err && <div className="error">{err}</div>}
        <button className="btn primary block" disabled={busy || !phone || pin.length < 4}>
          {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
      </form>
    </div>
  );
}
