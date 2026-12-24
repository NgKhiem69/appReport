// Trang đăng nhập bằng số điện thoại + mã PIN
import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../core/api.js';
import { useAuth } from '../../core/App.jsx';
import { Icon } from '../../core/Icon.jsx';
import { Field } from '../../core/Form.jsx';
import { LANGS, currentLang, setLang } from '../../core/prefs.js';
import { t } from '../../core/lang/index.js';
import './auth.css';

export default function Login() {
  const { user, login } = useAuth();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [phone, setPhone] = useState(localStorage.getItem('sr_phone') || '');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // Vào trang đầu của đúng giao diện: nhân viên → Chụp báo cáo, quản lý → Tổng quan (cùng địa chỉ "/", Today.jsx chọn theo vai trò).
  // Riêng link báo cáo gửi trong nhóm Zalo thì mở thẳng báo cáo đó
  const next = params.get('next') || '';
  const start = next.startsWith('/bao-cao?') ? next : '/';

  if (user) return <Navigate to={start} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const d = await api('/auth/login', { method: 'POST', body: { phone, pin } });
      localStorage.setItem('sr_phone', phone);
      login(d.token, d.user);
      nav(start, { replace: true });
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <div className="login-art">
        <div className="login-tiles" aria-hidden="true">{['camera', 'clipboard-check', 'box-seam'].map((n) => <span key={n}><Icon name={n} /></span>)}</div>
        <h1>{t('Hệ thống')}<br />{t('quản trị')}</h1>
      </div>
      <form className="login-form sheet-form" onSubmit={submit}>
        <h2>{t('Đăng nhập')}</h2>
        <Field label={t('Số điện thoại')}>
          <input type="tel" inputMode="numeric" autoComplete="username" placeholder={t('vd 0901234567')} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))} />
        </Field>
        <Field label={t('Mã PIN')} hint={t('Lần đầu, mã PIN là 4 số cuối số điện thoại.')}>
          <input className="pin" type="password" inputMode="numeric" autoComplete="current-password" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
        </Field>
        {err && <div className="error" role="alert">{err}</div>}
        <button className="btn primary" disabled={busy || phone.length < 9 || pin.length < 4}>{busy ? t('Đang đăng nhập…') : t('Đăng nhập')}</button>
        <div className="login-lang">
          {LANGS.map(([k, label]) => <button key={k} type="button" lang={k} aria-pressed={currentLang() === k} onClick={() => setLang(k)}>{label}</button>)}
        </div>
      </form>
    </div>
  );
}
