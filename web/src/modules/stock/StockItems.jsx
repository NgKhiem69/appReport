// Danh mục món của sổ tồn: thêm, đổi tên, sắp xếp, tắt món, đổi nhóm
import { useEffect, useState } from 'react';
import { api } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';

/** Quản lý: danh mục món của sổ (thêm, đổi tên, đổi nhóm, sắp xếp, tắt) */
export default function StockItems({ book, branchId }) {
  const [items, setItems] = useState(null);
  const [edit, setEdit] = useState(null); // {id, name, brand, grp}
  const [add, setAdd] = useState({ name: '', brand: '', grp: '' });
  const [err, setErr] = useState('');
  const [grpEdit, setGrpEdit] = useState(null); // { from, to }
  const qs = branchId ? '?branch_id=' + branchId : '';
  const load = () => api(`/stock/${book}/items${qs}`).then((d) => setItems(d.items)).catch((e) => setErr(e.message));
  useEffect(() => {
    load();
  }, [book, branchId]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (fn) => {
    setErr('');
    try {
      await fn();
      await load();
    } catch (e) {
      setErr(e.message);
    }
  };
  if (!items) return <div className="muted">Đang tải…</div>;
  const groups = [...new Set(items.map((i) => i.grp || 'Khác'))];
  const move = (i, dir) =>
    run(async () => {
      const a = items[i], b = items[i + dir];
      if (!b) return;
      await api('/stock/items/' + a.id, { method: 'PUT', body: { position: b.position } });
      await api('/stock/items/' + b.id, { method: 'PUT', body: { position: a.position } });
    });

  return (
    <div className="card stock-items">
      <p className="muted small">Sửa danh mục chỉ áp dụng cho sổ từ hôm nay; sổ đã gửi giữ nguyên.</p>
      {err && <div className="error">{err}</div>}
      <form
        className="item-add"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await api(`/stock/${book}/items`, { method: 'POST', body: { ...add, branch_id: branchId } });
            setAdd({ name: '', brand: add.brand && '', grp: add.grp });
          });
        }}
      >
        <input placeholder="Tên món mới" value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} />
        <input placeholder="Hãng (nếu có)" value={add.brand} onChange={(e) => setAdd({ ...add, brand: e.target.value })} />
        <input list={'grp-' + book} placeholder="Nhóm" value={add.grp} onChange={(e) => setAdd({ ...add, grp: e.target.value })} />
        <datalist id={'grp-' + book}>{groups.map((g) => <option key={g} value={g} />)}</datalist>
        <button className="btn primary small" disabled={!add.name.trim()}><Icon name="plus" /> Thêm</button>
      </form>
      {groups.map((g) => (
        <section key={g}>
          {grpEdit?.from === g ? (
            <form
              className="item-add grp-edit"
              onSubmit={(e) => {
                e.preventDefault();
                if (grpEdit.to.trim() === g) return setGrpEdit(null);
                const merge = groups.includes(grpEdit.to.trim());
                if (merge && !confirm(`Đã có nhóm "${grpEdit.to.trim()}". Gộp các món của "${g}" vào nhóm đó?`)) return;
                run(async () => {
                  await api(`/stock/${book}/groups`, { method: 'PUT', body: { from: g, to: grpEdit.to, branch_id: branchId } });
                  setGrpEdit(null);
                });
              }}
            >
              <input value={grpEdit.to} onChange={(e) => setGrpEdit({ ...grpEdit, to: e.target.value })} autoFocus aria-label="Tên nhóm mới" />
              <button className="btn primary small" disabled={!grpEdit.to.trim()}>Lưu tên nhóm</button>
              <button type="button" className="btn ghost small" onClick={() => setGrpEdit(null)}>Hủy</button>
            </form>
          ) : (
            <h4 className="grp-head">
              {g}
              <button className="icon-btn" title="Sửa tên nhóm" onClick={() => setGrpEdit({ from: g, to: g === 'Khác' ? '' : g })}>
                <Icon name="pencil" />
              </button>
              <button
                className="icon-btn danger"
                title="Xóa nhóm"
                onClick={() => {
                  const n = items.filter((it) => (it.grp || 'Khác') === g).length;
                  if (!confirm(`Xóa nhóm "${g}" và ${n} món trong nhóm khỏi sổ?\n\nSổ từ hôm nay sẽ không còn các món này. Sổ đã gửi trước đây vẫn giữ nguyên.`)) return;
                  run(() => api(`/stock/${book}/groups`, { method: 'DELETE', body: { name: g, branch_id: branchId } }));
                }}
              >
                <Icon name="trash" />
              </button>
            </h4>
          )}
          {items.map((it, i) =>
            (it.grp || 'Khác') !== g ? null : edit?.id === it.id ? (
              <form
                key={it.id}
                className="item-add"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    await api('/stock/items/' + it.id, { method: 'PUT', body: edit });
                    setEdit(null);
                  });
                }}
              >
                <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} autoFocus />
                <input placeholder="Hãng" value={edit.brand || ''} onChange={(e) => setEdit({ ...edit, brand: e.target.value })} />
                <input list={'grp-' + book} placeholder="Nhóm" value={edit.grp || ''} onChange={(e) => setEdit({ ...edit, grp: e.target.value })} />
                <button className="btn primary small">Lưu</button>
                <button type="button" className="btn ghost small" onClick={() => setEdit(null)}>Hủy</button>
              </form>
            ) : (
              <div key={it.id} className="item-line">
                <span className="grow">
                  {it.name} {it.brand && <small className="muted">· {it.brand}</small>}
                </span>
                <button className="icon-btn" title="Lên" onClick={() => move(i, -1)}><Icon name="arrow-up" /></button>
                <button className="icon-btn" title="Xuống" onClick={() => move(i, 1)}><Icon name="arrow-down" /></button>
                <button className="icon-btn" title="Sửa" onClick={() => setEdit({ id: it.id, name: it.name, brand: it.brand, grp: it.grp })}><Icon name="pencil" /></button>
                <button
                  className="icon-btn danger"
                  title="Bỏ khỏi sổ"
                  onClick={() => confirm(`Bỏ "${it.name}" khỏi sổ?`) && run(() => api('/stock/items/' + it.id, { method: 'DELETE' }))}
                >
                  <Icon name="trash" />
                </button>
              </div>
            ),
          )}
        </section>
      ))}
    </div>
  );
}
