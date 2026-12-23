// Ảnh đại diện: hiện chữ cái đầu hoặc ảnh, cho đổi / xóa ảnh
import { useRef, useState } from 'react';
import { api } from './api.js';
import { Icon } from './Icon.jsx';
import { t } from './lang/index.js';

const initial = (name) => (String(name || '?').trim().split(/\s+/).pop()[0] || '?').toUpperCase();

/** Ảnh đại diện tròn: có ảnh thì hiện ảnh, không thì chữ cái cuối tên */
export function Avatar({ user, size = 36 }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) };
  if (user?.avatar) return <img className="avatar avatar-img" style={style} src={user.avatar} alt="" />;
  return (
    <span className="avatar" style={style}>
      {initial(user?.name)}
    </span>
  );
}

/** Ảnh đại diện lớn + nút đổi / xóa ảnh. onChange(userMới) */
export function AvatarEditor({ user, size = 96, onChange }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async (fn) => {
    setErr('');
    setBusy(true);
    try {
      onChange((await fn()).user);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const pick = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const form = new FormData();
    form.append('photo', f);
    run(() => api(`/users/${user.id}/avatar`, { method: 'POST', form }));
  };
  return (
    <div className="avatar-edit">
      <button type="button" className="avatar-btn" onClick={() => input.current?.click()} disabled={busy} title={t('Đổi ảnh đại diện')}>
        <Avatar user={user} size={size} />
        <span className="avatar-cam"><Icon name={busy ? 'hourglass-split' : 'camera-fill'} /></span>
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={pick} />
      <div className="avatar-actions">
        <button type="button" className="link" disabled={busy} onClick={() => input.current?.click()}>
          {user.avatar ? t('Đổi ảnh') : t('Thêm ảnh')}
        </button>
        {user.avatar && (
          <button type="button" className="link danger" disabled={busy} onClick={() => confirm(t('Xóa ảnh đại diện?')) && run(() => api(`/users/${user.id}/avatar`, { method: 'DELETE' }))}>
            {t('Xóa ảnh')}
          </button>
        )}
      </div>
      {err && <div className="error small">{err}</div>}
    </div>
  );
}
