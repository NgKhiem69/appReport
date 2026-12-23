// Danh mục đồ khô thu ngân đếm khi chốt ca (quản lý). Bấm vào 1 món để sửa, đổi chỗ hoặc xóa
import { useEffect, useState } from 'react';
import { api } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { t } from '../../core/lang/index.js';

export default function DryItems({ branchId }) {
  const [items, setItems] = useState(null);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(null); // { id, name }
  const [err, setErr] = useState('');
  const load = () => api('/dry-items?branch_id=' + branchId).then((d) => setItems(d.items));
  useEffect(() => { load().catch((e) => setErr(e.message)); }, [branchId]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (fn) => {
    setErr('');
    try {
      await fn();
      await load();
    } catch (e) {
      setErr(e.message);
    }
  };
  const save = (id, body) => api('/dry-items/' + id, { method: 'PUT', body });
  const move = (i, dir) =>
    run(async () => {
      await save(items[i].id, { position: i + dir + 1 });
      await save(items[i + dir].id, { position: i + 1 });
    });

  if (!items) return err ? <div className="error">{err}</div> : <div className="muted">{t('Đang tải…')}</div>;
  return (
    <div className="book-list">
      <p className="muted book-how">{t('Các món thu ngân phải đếm mỗi lần chốt ca.')}</p>
      {err && <div className="error">{err}</div>}
      <form className="add-line" onSubmit={(e) => { e.preventDefault(); run(async () => { await api('/dry-items', { method: 'POST', body: { name, branch_id: branchId } }); setName(''); }); }}>
        <input placeholder={t('Tên món mới')} aria-label={t('Tên món mới')} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn primary" disabled={!name.trim()}><Icon name="plus-lg" /> {t('Thêm')}</button>
      </form>
      <section className="card edit-group">
        {!items.length && <p className="muted">{t('Chưa có món nào.')}</p>}
        {items.map((it, i) =>
          editing?.id === it.id ? (
            <form key={it.id} className="edit-form" onSubmit={(e) => { e.preventDefault(); run(async () => { await save(it.id, { name: editing.name }); setEditing(null); }); }}>
              <label>{t('Tên món')}<input value={editing.name} autoFocus onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></label>
              <div className="edit-btns">
                <button type="button" className="icon-btn" aria-label={t('Chuyển lên')} disabled={i === 0} onClick={() => move(i, -1)}><Icon name="arrow-up" /></button>
                <button type="button" className="icon-btn" aria-label={t('Chuyển xuống')} disabled={i === items.length - 1} onClick={() => move(i, 1)}><Icon name="arrow-down" /></button>
                <button type="button" className="icon-btn danger" aria-label={t('Xóa món')} onClick={() => confirm(t`Xóa "${it.name}" khỏi sổ đồ khô?`) && run(() => api('/dry-items/' + it.id, { method: 'DELETE' }))}><Icon name="trash" /></button>
                <button type="button" className="btn ghost" onClick={() => setEditing(null)}>{t('Hủy')}</button>
                <button className="btn primary" disabled={!editing.name.trim()}>{t('Lưu')}</button>
              </div>
            </form>
          ) : (
            <button key={it.id} className="edit-row" onClick={() => setEditing({ id: it.id, name: it.name })}><span className="grow">{it.name}</span><Icon name="pencil" /></button>
          ),
        )}
      </section>
    </div>
  );
}
