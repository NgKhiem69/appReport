// Lưới ảnh phải chụp của 1 khung. Bấm vào ảnh để sửa, bấm dấu + để thêm
import { useState } from 'react';
import { api } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import ItemSheet from './ItemSheet.jsx';
import { t } from '../../../core/lang/index.js';

export default function PhotoItems({ slotId, items, sharedCount = 1, reload }) {
  const [open, setOpen] = useState(null); // null | 'new' | hạng mục đang sửa
  const item = open === 'new' ? null : open;
  const done = () => {
    setOpen(null);
    reload();
  };
  return (
    <>
      <p className="slot-label">{t('Ảnh phải chụp, bấm vào để sửa')}</p>
      <div className="photo-items">
        {items.map((it) => (
          <button key={it.id} onClick={() => setOpen(it)}>
            {it.sample_url ? <img src={it.sample_url} alt="" loading="lazy" /> : <span className="photo-none">{t('Chưa có mẫu')}</span>}
            {it.title}
          </button>
        ))}
        <button onClick={() => setOpen('new')}><span className="photo-none"><Icon name="plus-lg" /></span>{t('Thêm ảnh')}</button>
      </div>
      {open && (
        <ItemSheet
          item={item}
          onClose={() => setOpen(null)}
          onSave={async (form) => {
            await (item ? api('/items/' + item.id, { method: 'PUT', form }) : api(`/slots/${slotId}/items`, { method: 'POST', form }));
            done();
          }}
          onDelete={async () => {
            await api('/items/' + item.id, { method: 'DELETE' });
            done();
          }}
          deleteNote={sharedCount > 1 ? t` ở cả ${sharedCount} khung dùng chung` : ''}
        />
      )}
    </>
  );
}
