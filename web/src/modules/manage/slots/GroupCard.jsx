// Thẻ 1 nhóm khung: giờ các ca, hạng mục ảnh, checklist, sửa / xóa nhóm
import { useState } from 'react';
import { api, ROLE_LABEL } from '../../../core/api.js';
import GroupForm from './GroupForm.jsx';
import ItemsList from './ItemsList.jsx';
import { GroupChecklist } from './Checklist.jsx';

const addMin = (start, add) => {
  const [h, m] = start.split(':').map(Number);
  const t = (h * 60 + m + add) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

/** 1 nhóm khung: 4 ca × (đầu / giữa / cuối ca) + hạng mục/ảnh mẫu dùng chung */
export default function GroupCard({ group: g, reload }) {
  const [editing, setEditing] = useState(false);
  const [ck, setCk] = useState(null); // null | 'pick' | { items }
  // Gom khung theo ca, mỗi ca xếp đầu → giữa → cuối ca
  const ORDER = { dau: 0, giua: 1, cuoi: 2 };
  const KIND = { dau: 'Đầu ca', giua: 'Giữa ca', cuoi: 'Cuối ca' };
  const shifts = [0, 1, 2, 3]
    .map((n) => g.slots.filter((s) => s.shift === n).sort((a, b) => ORDER[a.moment] - ORDER[b.moment]))
    .filter((p) => p.length);
  const shiftOf = (name) => name.replace(/^.*\s(đầu|giữa|cuối) ca\s*/i, '');

  return (
    <div className="card group-card">
      {editing ? (
        <GroupForm
          initial={{ name: g.name, role: g.role, moments: g.moments }}
          onCancel={() => setEditing(false)}
          onSave={async (v) => {
            await api('/slot-groups/' + g.key, { method: 'PUT', body: v });
            setEditing(false);
            reload();
          }}
        />
      ) : (
        <div className="item-head">
          <div className="grow">
            <b className="group-name">{g.name}</b> <span className="muted">· {ROLE_LABEL[g.role]}</span>
            <div className="muted small">
              Hằng ngày · {g.moments.map((m) => KIND[m].toLowerCase()).join(', ')} · {g.slots.length} khung dùng chung hạng mục + ảnh mẫu
            </div>
          </div>
          <button className="btn small ghost" onClick={() => setEditing(true)}>
            Sửa
          </button>
          <button
            className="btn small danger"
            onClick={async () => {
              if (!confirm(`Tắt khung "${g.name}" (cả ${g.slots.length} khung)? Báo cáo cũ vẫn được giữ.`)) return;
              await api('/slot-groups/' + g.key, { method: 'DELETE' });
              reload();
            }}
          >
            Tắt
          </button>
        </div>
      )}

      <div className="shift-grid">
        {shifts.map((pair) => (
          <div key={pair[0].id} className="shift-box">
            <b>Ca {shiftOf(pair[0].name).replace(/h00/g, 'h')}</b>
            {pair.map((s) => (
              <div key={s.id} className="slot-line small">
                <span className="muted">{KIND[s.moment] || ''}</span>
                <b>
                  {s.start_time.replace(':', 'h')}–{addMin(s.start_time, s.deadline_min + s.late_min).replace(':', 'h').replace(/^00h00$/, '24h00')}
                </b>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="muted small items-title">Hạng mục chụp ảnh + checklist (dùng chung cho cả {g.slots.length} khung)</div>
      <ItemsList
        slotId={g.item_slot_id}
        items={g.items}
        sharedCount={g.slots.length}
        reload={reload}
        hasChecklist={g.checklist.length > 0}
        onChecklist={() => setCk(g.checklist.length ? { items: g.checklist.map((c) => c.text) } : 'pick')}
      />
      <GroupChecklist group={g} reload={reload} editing={ck} setEditing={setCk} />
    </div>
  );
}
