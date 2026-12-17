// Thẻ 1 khung lẻ (không thuộc nhóm)
import { useState } from 'react';
import { api, ROLE_LABEL, WEEKDAYS } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import SlotForm from './SlotForm.jsx';
import ItemsList from './ItemsList.jsx';

export default function SlotCard({ slot, reload }) {
  const [editing, setEditing] = useState(false);
  const days = WEEKDAYS.filter(([d]) => slot.weekdays.includes(d)).map(([, l]) => l).join(' ');

  const end = (start, add) => {
    const [h, m] = start.split(':').map(Number);
    const t = (h * 60 + m + add) % 1440;
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  };

  return (
    <div className="card">
      {editing ? (
        <SlotForm
          initial={slot}
          onCancel={() => setEditing(false)}
          onSave={async (v) => {
            await api('/slots/' + slot.id, { method: 'PUT', body: v });
            setEditing(false);
            reload();
          }}
        />
      ) : (
        <div className="item-head">
          <div className="grow">
            <b>{slot.name}</b> <span className="muted">· {ROLE_LABEL[slot.role]}</span>
            <div className="muted small">
              Giờ chụp {slot.start_time}–{end(slot.start_time, slot.deadline_min)} · gửi lên đến{' '}
              {end(slot.start_time, slot.deadline_min + slot.late_min)} · {days}
            </div>
            {slot.shared_count > 1 && (
              <div className="muted small">
                <Icon name="link-45deg" /> Hạng mục + ảnh mẫu dùng chung cho {slot.shared_count} khung {ROLE_LABEL[slot.role]?.toLowerCase()}
              </div>
            )}
          </div>
          <button className="btn small ghost" onClick={() => setEditing(true)}>
            Sửa
          </button>
          <button
            className="btn small danger"
            onClick={async () => {
              if (!confirm(`Tắt khung "${slot.name}"? Báo cáo cũ vẫn được giữ.`)) return;
              await api('/slots/' + slot.id, { method: 'DELETE' });
              reload();
            }}
          >
            Tắt
          </button>
        </div>
      )}

      <ItemsList slotId={slot.id} items={slot.items} sharedCount={slot.shared_count} reload={reload} />
    </div>
  );
}
