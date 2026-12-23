// Form thêm / sửa nhân viên: thông tin, chi nhánh, vai trò (chọn được nhiều), đang làm hay đã nghỉ, đặt lại mã PIN
import { useState } from 'react';
import { ROLE_LABEL } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import DateInput from '../../../core/DateInput.jsx';
import { EmailInput, Field, Picks, Toggle, useSave } from '../../../core/Form.jsx';
import { t } from '../../../core/lang/index.js';

const last4 = (phone) => String(phone || '').replace(/\D/g, '').slice(-4);

export default function StaffForm({ initial, branches, admin, onSave, onDirty }) {
  const [v, setV] = useState(initial);
  const { busy, err, run } = useSave();
  const set = (patch) => {
    setV({ ...v, ...patch });
    onDirty(true);
  };
  const roles = Object.entries(ROLE_LABEL).filter(([r]) => admin || r !== 'admin');

  return (
    <form className="sheet-form" onSubmit={(e) => { e.preventDefault(); run(() => onSave(v)); }}>
      <Field label={t('Họ tên')}><input value={v.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label={t('Số điện thoại đăng nhập')} hint={!initial.id && t`Mã PIN ban đầu là ${v.phone.length >= 9 ? last4(v.phone) : t('4 số cuối số điện thoại')}.`}>
        <input type="tel" inputMode="tel" value={v.phone} onChange={(e) => set({ phone: e.target.value.replace(/\D/g, '').slice(0, 11) })} />
      </Field>
      <Field label={t('Gmail (không bắt buộc)')}><EmailInput value={v.email || ''} onChange={(e) => set({ email: e.target.value })} /></Field>
      {initial.id && (
        <>
          <Field as="div" label={t('Ngày sinh')}><DateInput value={v.birthday || ''} onChange={(e) => set({ birthday: e.target.value })} /></Field>
          <Field label={t('Địa chỉ')}><input value={v.address || ''} maxLength={200} onChange={(e) => set({ address: e.target.value })} /></Field>
        </>
      )}
      {admin && (
        <Field label={t('Chi nhánh')}>
          <select value={v.branch_id || ''} onChange={(e) => set({ branch_id: e.target.value ? Number(e.target.value) : null })}>
            <option value="">{t('Mọi chi nhánh (quản trị)')}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </Field>
      )}
      <Picks label={t('Vai trò, chọn được nhiều')} options={roles} value={v.roles} onPick={(r) => set({ roles: r })} />
      {initial.id && <Toggle on={v.active} onChange={(active) => set({ active })}>{t('Đang làm việc')}</Toggle>}
      {err && <div className="error">{err}</div>}
      <button className="btn primary" disabled={busy || !v.name.trim() || v.phone.length < 9 || !v.roles.length}>{busy ? t('Đang lưu…') : t('Lưu')}</button>
      {initial.id && (
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => confirm(t`Đặt lại mã PIN của ${initial.name} về 4 số cuối số điện thoại (${last4(initial.phone)})?`) && run(() => onSave({ reset_pin: true }))}
        >
          <Icon name="arrow-counterclockwise" /> {t('Đặt lại mã PIN')}
        </button>
      )}
    </form>
  );
}
