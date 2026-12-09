import { useState } from 'react';
import { api, ROLE_LABEL, WEEKDAYS } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import SlotForm from './SlotForm.jsx';
import ItemEditor from './ItemEditor.jsx';

export default function SlotCard({ slot, reload }) {
  const [editing, setEditing] = useState(false);
  const [editItem, setEditItem] = useState(null); // id | 'new'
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
            {!!slot.cash_close && <span className="badge blue"><Icon name="cash-stack" /> Chốt ca</span>}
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

      <div className="items">
        {slot.items.map((it, i) =>
          editItem === it.id ? (
            <ItemEditor
              key={it.id}
              item={it}
              onCancel={() => setEditItem(null)}
              onSave={async (form) => {
                await api('/items/' + it.id, { method: 'PUT', form });
                setEditItem(null);
                reload();
              }}
              onDelete={async () => {
                if (!confirm(`Xóa hạng mục "${it.title}" và ảnh mẫu${slot.shared_count > 1 ? ` ở cả ${slot.shared_count} khung dùng chung` : ''}?`)) return;
                await api('/items/' + it.id, { method: 'DELETE' });
                setEditItem(null);
                reload();
              }}
            />
          ) : (
            <div key={it.id} className="item-row" onClick={() => setEditItem(it.id)}>
              <span className="num">{i + 1}</span>
              {it.sample_url ? <img src={it.sample_url} alt="" /> : <span className="thumb-ph">Chưa có mẫu</span>}
              <div className="grow">
                <b>{it.title}</b>
                {it.criteria && <div className="muted small">{it.criteria}</div>}
                {it.sample_owner && <div className="muted small">Ảnh mẫu của {it.sample_owner}</div>}
              </div>
              <span className="muted small">Sửa <Icon name="chevron-right" /></span>
            </div>
          ),
        )}
        {editItem === 'new' ? (
          <ItemEditor
            onCancel={() => setEditItem(null)}
            onSave={async (form) => {
              await api(`/slots/${slot.id}/items`, { method: 'POST', form });
              setEditItem(null);
              reload();
            }}
          />
        ) : (
          <button className="btn small ghost" onClick={() => setEditItem('new')}>
            + Thêm hạng mục
          </button>
        )}
      </div>
    </div>
  );
}
