// Thẻ 1 khung lẻ (kiểu cũ, không thuộc nhóm theo ca)
import { useState } from 'react';
import { api, ROLE_LABEL, WEEKDAYS } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import SlotSheet from './SlotSheet.jsx';
import PhotoItems from './PhotoItems.jsx';
import { t, ts } from '../../../core/lang/index.js';

const after = (start, add) => {
  const [h, m] = start.split(':').map(Number);
  const t = (h * 60 + m + add) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

export default function SlotCard({ slot, reload }) {
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState('');
  const days = WEEKDAYS.filter(([d]) => slot.weekdays.includes(d)).map(([, l]) => l);
  const turnOff = async () => {
    if (!confirm(t`Tắt khung "${slot.name}"? Báo cáo cũ vẫn được giữ.`)) return;
    try {
      await api('/slots/' + slot.id, { method: 'DELETE' });
      reload();
    } catch (e) {
      setErr(e.message);
    }
  };
  return (
    <article className="card slot-card">
      <header>
        <div className="grow">
          <h3>{ts(slot.name)}</h3>
          <span className="muted">{ROLE_LABEL[slot.role]}, {days.length === 7 ? t('hằng ngày') : days.join(' ')}</span>
        </div>
        <button className="icon-btn soft" aria-label={t('Sửa khung ') + slot.name} onClick={() => setEditing(true)}><Icon name="pencil" /></button>
        <button className="icon-btn soft danger" aria-label={t('Tắt khung ') + slot.name} onClick={turnOff}><Icon name="power" /></button>
      </header>
      {err && <div className="error">{err}</div>}
      <p className="slot-one">{t('Chụp')} {slot.start_time}–{after(slot.start_time, slot.deadline_min)}{t(', nhận trễ đến')} {after(slot.start_time, slot.deadline_min + slot.late_min)}</p>
      {slot.shared_count > 1 && <p className="muted small">{t`Ảnh mẫu dùng chung cho ${slot.shared_count} khung ${ROLE_LABEL[slot.role]?.toLowerCase()}.`}</p>}
      <PhotoItems slotId={slot.id} items={slot.items} sharedCount={slot.shared_count} reload={reload} />
      {editing && (
        <SlotSheet
          slot={slot}
          onClose={() => setEditing(false)}
          onSave={async (v) => {
            await api('/slots/' + slot.id, { method: 'PUT', body: v });
            setEditing(false);
            reload();
          }}
        />
      )}
    </article>
  );
}
