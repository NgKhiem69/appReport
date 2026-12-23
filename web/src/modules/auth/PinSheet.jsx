// Bảng đổi mã PIN: nhập mã cũ và mã mới (4 đến 6 số)
import { useState } from 'react';
import { api } from '../../core/api.js';
import Sheet from '../../core/Sheet.jsx';
import { Field, useSave } from '../../core/Form.jsx';
import { t } from '../../core/lang/index.js';

const digits = (e) => e.target.value.replace(/\D/g, '').slice(0, 6);

export default function PinSheet({ onClose, onDone }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const { busy, err, run } = useSave();
  const save = async () => {
    await api('/auth/pin', { method: 'POST', body: { current, next } });
    onDone(t('Đã đổi mã PIN.'));
  };
  return (
    <Sheet title={t('Đổi mã PIN')} onClose={onClose}>
      <form className="sheet-form" onSubmit={(e) => { e.preventDefault(); run(save); }}>
        <Field label={t('Mã PIN hiện tại')}><input className="pin" type="password" inputMode="numeric" autoComplete="current-password" value={current} onChange={(e) => setCurrent(digits(e))} /></Field>
        <Field label={t('Mã PIN mới')} hint={t('4 đến 6 số, dùng để đăng nhập.')}><input className="pin" type="password" inputMode="numeric" autoComplete="new-password" value={next} onChange={(e) => setNext(digits(e))} /></Field>
        {err && <div className="error">{err}</div>}
        <button className="btn primary" disabled={busy || current.length < 4 || next.length < 4}>{busy ? t('Đang lưu…') : t('Đổi mã PIN')}</button>
        <p className="muted small">{t('Quên mã PIN thì nhờ quản lý đặt lại về 4 số cuối số điện thoại.')}</p>
      </form>
    </Sheet>
  );
}
