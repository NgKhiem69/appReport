// Bảng sửa khung lẻ: giờ mở, hạn gửi, thời gian nhận trễ, ngày trong tuần
import { useState } from 'react';
import { ROLE_LABEL, STAFF_ROLES, WEEKDAYS } from '../../../core/api.js';
import Sheet from '../../../core/Sheet.jsx';
import { Field, Picks, useSave } from '../../../core/Form.jsx';
import { t } from '../../../core/lang/index.js';

export default function SlotSheet({ slot, onSave, onClose }) {
  const [v, setV] = useState(slot);
  const { busy, err, run } = useSave();
  const input = (k, more) => <input value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} {...more} />;
  return (
    <Sheet title={t('Sửa khung')} onClose={onClose} dirty={JSON.stringify(v) !== JSON.stringify(slot)}>
      <form
        className="sheet-form"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => onSave({ ...v, deadline_min: Number(v.deadline_min), late_min: Number(v.late_min) }));
        }}
      >
        <Field label={t('Tên khung')}>{input('name')}</Field>
        <Picks label={t('Ai phụ trách')} options={STAFF_ROLES.map((r) => [r, ROLE_LABEL[r]])} value={v.role} onPick={(role) => setV({ ...v, role })} />
        <Field label={t('Giờ bắt đầu')}>{input('start_time', { type: 'time' })}</Field>
        <Field label={t('Hạn nộp (số phút sau giờ bắt đầu)')}>{input('deadline_min', { type: 'number', min: 1 })}</Field>
        <Field label={t('Nhận trễ thêm (phút)')}>{input('late_min', { type: 'number', min: 0 })}</Field>
        <Picks label={t('Ngày trong tuần')} options={WEEKDAYS} value={v.weekdays.split('')} onPick={(days) => setV({ ...v, weekdays: days.join('') })} />
        {err && <div className="error">{err}</div>}
        <button className="btn primary" disabled={busy || !v.name.trim()}>{busy ? t('Đang lưu…') : t('Lưu')}</button>
      </form>
    </Sheet>
  );
}
