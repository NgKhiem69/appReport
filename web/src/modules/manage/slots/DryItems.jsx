// Danh mục đồ khô thu ngân đếm khi chốt ca: thêm, đổi tên, sắp xếp, xóa
import { useEffect, useState } from 'react';
import { api } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';

export default function DryItems({ branchId, defaultOpen = false }) {
  const [items, setItems] = useState(null);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(defaultOpen);
  const load = () => api('/dry-items?branch_id=' + branchId).then((d) => setItems(d.items)).catch((e) => setErr(e.message));
  useEffect(() => {
    if (branchId && open) load();
  }, [branchId, open]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (fn) => {
    setErr('');
    try {
      await fn();
      await load();
    } catch (e) {
      setErr(e.message);
    }
  };
  const move = (i, dir) =>
    run(async () => {
      const a = items[i], b = items[i + dir];
      if (!b) return;
      await api('/dry-items/' + a.id, { method: 'PUT', body: { position: i + dir + 1 } });
      await api('/dry-items/' + b.id, { method: 'PUT', body: { position: i + 1 } });
    });
  return (
    <div className="card">
      <div className="item-head" onClick={() => setOpen(!open)} style={{ cursor: 'pointer' }}>
        <div className="grow">
          <b><Icon name="box-seam" /> Sổ đồ khô</b>
          <div className="muted small">Danh sách món thu ngân đếm khi chốt ca</div>
        </div>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} />
      </div>
      {open && (
        <>
          {err && <div className="error">{err}</div>}
          {!items ? (
            <div className="muted">Đang tải…</div>
          ) : (
            <div className="dry-list">
              {items.map((it, i) => (
                <div key={it.id} className="dry-row">
                  <span className="grow">{it.name}</span>
                  <button className="btn small ghost" title="Lên" onClick={() => move(i, -1)} disabled={i === 0}><Icon name="arrow-up" /></button>
                  <button className="btn small ghost" title="Xuống" onClick={() => move(i, 1)} disabled={i === items.length - 1}><Icon name="arrow-down" /></button>
                  <button className="btn small ghost" title="Đổi tên" onClick={() => { const n = prompt('Tên món', it.name); if (n) run(() => api('/dry-items/' + it.id, { method: 'PUT', body: { name: n } })); }}><Icon name="pencil" /></button>
                  <button className="btn small ghost" title="Xóa" onClick={() => confirm('Xóa "' + it.name + '" khỏi sổ đồ khô?') && run(() => api('/dry-items/' + it.id, { method: 'DELETE' }))}><Icon name="trash" /></button>
                </div>
              ))}
            </div>
          )}
          <form className="seg" onSubmit={(e) => { e.preventDefault(); if (name.trim()) run(async () => { await api('/dry-items', { method: 'POST', body: { name, branch_id: branchId } }); setName(''); }); }}>
            <input className="grow" placeholder="Tên món mới" value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn primary"><Icon name="plus-lg" /> Thêm</button>
          </form>
        </>
      )}
    </div>
  );
}
