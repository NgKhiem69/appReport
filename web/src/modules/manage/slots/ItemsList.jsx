// Danh sách hạng mục của khung + chọn thêm loại hạng mục (ảnh hoặc checklist)
import { useState } from 'react';
import { api } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import ItemEditor from './ItemEditor.jsx';

/** Danh sách hạng mục + ảnh mẫu của 1 khung (nếu khung thuộc nhóm thì sửa 1 lần áp dụng cả nhóm) */
export default function ItemsList({ slotId, items, sharedCount = 1, reload, onChecklist, hasChecklist }) {
  const [editItem, setEditItem] = useState(null); // id | 'new' | 'choose'
  const slot = { id: slotId, shared_count: sharedCount };
  return (
    <div className="items">
      {items.map((it, i) =>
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
      ) : editItem === 'choose' ? (
        <div className="add-choose">
          <div className="muted small">Thêm loại hạng mục nào?</div>
          <div className="ck-choices">
            <button type="button" className="ck-choice" onClick={() => setEditItem('new')}>
              <Icon name="camera" />
              <b>Hạng mục ảnh</b>
              <small>chụp ảnh, so với ảnh mẫu</small>
            </button>
            <button type="button" className="ck-choice" onClick={() => { setEditItem(null); onChecklist(); }}>
              <Icon name="list-check" />
              <b>{hasChecklist ? 'Sửa checklist' : 'Checklist'}</b>
              <small>nhà vệ sinh, pha chế, phục vụ</small>
            </button>
          </div>
          <button type="button" className="btn small ghost" onClick={() => setEditItem(null)}>Hủy</button>
        </div>
      ) : (
        <button className="btn small ghost" onClick={() => setEditItem(onChecklist ? 'choose' : 'new')}>
          + Thêm hạng mục
        </button>
      )}
    </div>
  );
}
