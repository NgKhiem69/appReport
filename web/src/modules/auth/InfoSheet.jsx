// Bảng tự sửa thông tin cá nhân: họ tên, Gmail, ngày sinh, địa chỉ
import { useState } from 'react';
import { api } from '../../core/api.js';
import { useAuth } from '../../core/App.jsx';
import DateInput from '../../core/DateInput.jsx';
import Sheet from '../../core/Sheet.jsx';
import { EmailInput, Field, useSave } from '../../core/Form.jsx';
import { t } from '../../core/lang/index.js';

export default function InfoSheet({ onClose, onDone }) {
  const { user, setUser } = useAuth();
  const [initial] = useState({ name: user.name, email: user.email || '', birthday: user.birthday || '', address: user.address || '' });
  const [v, setV] = useState(initial);
  const { busy, err, run } = useSave();
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const save = async () => {
    const d = await api('/auth/me', { method: 'PUT', body: v });
    setUser({ ...user, ...d.user });
    onDone(t('Đã lưu thông tin.'));
  };
  return (
    <Sheet title={t('Thông tin cá nhân')} onClose={onClose} dirty={JSON.stringify(v) !== JSON.stringify(initial)}>
      <form className="sheet-form" onSubmit={(e) => { e.preventDefault(); run(save); }}>
        <Field label={t('Họ tên')}><input value={v.name} maxLength={60} onChange={set('name')} /></Field>
        <Field label="Gmail"><EmailInput value={v.email} onChange={set('email')} /></Field>
        <Field as="div" label={t('Ngày sinh')}><DateInput value={v.birthday} onChange={set('birthday')} /></Field>
        <Field label={t('Địa chỉ')}><input value={v.address} maxLength={200} onChange={set('address')} /></Field>
        {err && <div className="error">{err}</div>}
        <button className="btn primary" disabled={busy || !v.name.trim()}>{busy ? t('Đang lưu…') : t('Lưu thông tin')}</button>
      </form>
    </Sheet>
  );
}
