// Danh mục món của sổ tồn (quản lý). Bấm vào 1 món để sửa, đổi chỗ hoặc bỏ khỏi sổ
import { useEffect, useState } from 'react';
import { api } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { t } from '../../core/lang/index.js';

const groupOf = (it) => it.grp || 'Khác';
const BLANK = { name: '', brand: '', grp: '' };

function ItemFields({ value, onChange, list }) {
  const input = (k, label, more) => <label className="grow">{label}<input value={value[k] || ''} onChange={(e) => onChange({ ...value, [k]: e.target.value })} {...more} /></label>;
  return <div className="edit-fields">{input('name', t('Tên món'), { autoFocus: true })}{input('brand', t('Hãng'))}{input('grp', t('Nhóm'), { list })}</div>;
}

export default function StockItems({ book, branchId }) {
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null); // món đang mở để sửa
  const [adding, setAdding] = useState(null); // món mới đang nhập
  const [group, setGroup] = useState(null); // { from, to } nhóm đang đổi tên
  const [err, setErr] = useState('');
  const load = () => api(`/stock/${book}/items${branchId ? '?branch_id=' + branchId : ''}`).then((d) => setItems(d.items));
  useEffect(() => { load().catch((e) => setErr(e.message)); }, [book, branchId]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (fn) => {
    setErr('');
    try {
      await fn();
      await load();
    } catch (e) {
      setErr(e.message);
    }
  };
  if (!items) return err ? <div className="error">{err}</div> : <div className="muted">{t('Đang tải…')}</div>;
  const groups = [...new Set(items.map(groupOf))];
  const save = (id, body) => api('/stock/items/' + id, { method: 'PUT', body });

  // Đổi chỗ với món liền trên / dưới trong cùng nhóm
  const neighbour = (it, dir) => {
    const mates = items.filter((x) => groupOf(x) === groupOf(it));
    return mates[mates.indexOf(it) + dir];
  };
  const move = (it, dir) => {
    const other = neighbour(it, dir);
    run(async () => {
      await save(it.id, { position: other.position });
      await save(other.id, { position: it.position });
    });
  };
  const renameGroup = (e) => {
    e.preventDefault();
    const to = group.to.trim();
    if (to === group.from) return setGroup(null);
    if (groups.includes(to) && !confirm(t`Đã có nhóm "${to}". Gộp các món của "${group.from}" vào nhóm đó?`)) return;
    run(async () => {
      await api(`/stock/${book}/groups`, { method: 'PUT', body: { from: group.from, to, branch_id: branchId } });
      setGroup(null);
    });
  };
  const removeGroup = () => {
    const n = items.filter((it) => groupOf(it) === group.from).length;
    if (!confirm(t`Xóa nhóm "${group.from}" và ${n} món trong nhóm khỏi sổ?\n\nSổ từ hôm nay sẽ không còn các món này. Sổ đã gửi vẫn giữ nguyên.`)) return;
    run(async () => {
      await api(`/stock/${book}/groups`, { method: 'DELETE', body: { name: group.from, branch_id: branchId } });
      setGroup(null);
    });
  };

  return (
    <div className="book-list">
      <p className="muted book-how">{t('Thay đổi áp dụng cho sổ từ hôm nay. Sổ đã gửi giữ nguyên.')}</p>
      {err && <div className="error">{err}</div>}
      <datalist id="stock-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
      {!adding ? (
        <button className="btn primary" onClick={() => setAdding(BLANK)}><Icon name="plus-lg" /> {t('Thêm món')}</button>
      ) : (
        <form
          className="card edit-form"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api(`/stock/${book}/items`, { method: 'POST', body: { ...adding, branch_id: branchId } });
              setAdding({ ...BLANK, grp: adding.grp }); // giữ nhóm để thêm tiếp món cùng nhóm
            });
          }}
        >
          <ItemFields value={adding} onChange={setAdding} list="stock-groups" />
          <div className="edit-btns">
            <button type="button" className="btn ghost" onClick={() => setAdding(null)}>{t('Xong')}</button>
            <button className="btn primary" disabled={!adding.name.trim()}>{t('Thêm vào sổ')}</button>
          </div>
        </form>
      )}

      {groups.map((g) => (
        <section key={g} className="card edit-group">
          {group?.from === g ? (
            <form className="edit-form" onSubmit={renameGroup}>
              <label>{t('Tên nhóm')}<input value={group.to} onChange={(e) => setGroup({ ...group, to: e.target.value })} autoFocus /></label>
              <div className="edit-btns">
                <button type="button" className="btn danger" onClick={removeGroup}><Icon name="trash" /> {t('Xóa nhóm')}</button>
                <button type="button" className="btn ghost" onClick={() => setGroup(null)}>{t('Hủy')}</button>
                <button className="btn primary" disabled={!group.to.trim()}>{t('Lưu')}</button>
              </div>
            </form>
          ) : (
            <header><h3 className="grow">{g === 'Khác' ? t('Khác') : g}</h3><button className="link" onClick={() => setGroup({ from: g, to: g === 'Khác' ? '' : g })}>{t('Sửa nhóm')}</button></header>
          )}
          {items.filter((it) => groupOf(it) === g).map((it) =>
            editing?.id === it.id ? (
              <form
                key={it.id}
                className="edit-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    await save(it.id, editing);
                    setEditing(null);
                  });
                }}
              >
                <ItemFields value={editing} onChange={setEditing} list="stock-groups" />
                <div className="edit-btns">
                  <button type="button" className="icon-btn" aria-label={t('Chuyển lên')} disabled={!neighbour(it, -1)} onClick={() => move(it, -1)}><Icon name="arrow-up" /></button>
                  <button type="button" className="icon-btn" aria-label={t('Chuyển xuống')} disabled={!neighbour(it, 1)} onClick={() => move(it, 1)}><Icon name="arrow-down" /></button>
                  <button type="button" className="icon-btn danger" aria-label={t('Bỏ khỏi sổ')} onClick={() => confirm(t`Bỏ "${it.name}" khỏi sổ?`) && run(() => api('/stock/items/' + it.id, { method: 'DELETE' }))}><Icon name="trash" /></button>
                  <button type="button" className="btn ghost" onClick={() => setEditing(null)}>{t('Hủy')}</button>
                  <button className="btn primary" disabled={!editing.name.trim()}>{t('Lưu')}</button>
                </div>
              </form>
            ) : (
              <button key={it.id} className="edit-row" onClick={() => setEditing({ id: it.id, name: it.name, brand: it.brand, grp: it.grp })}>
                <span className="grow">{it.name}{it.brand && <small>{it.brand}</small>}</span>
                <Icon name="pencil" />
              </button>
            ),
          )}
        </section>
      ))}
    </div>
  );
}
