import { useEffect, useState } from 'react';
import { api } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';

let templatesCache = null;
const loadTemplates = () => (templatesCache ||= api('/checklist-templates').then((d) => d.templates));

/** Chọn mẫu checklist: Nhà vệ sinh / Pha chế / Phục vụ / Tự soạn */
export function ChecklistPicker({ onPick, onCancel }) {
  const [tpls, setTpls] = useState(null);
  useEffect(() => {
    loadTemplates().then(setTpls).catch(() => setTpls([]));
  }, []);
  return (
    <div className="ck-picker">
      <div className="muted small">Chọn mẫu checklist (sửa lại được sau khi chọn):</div>
      <div className="ck-choices">
        {(tpls || []).map((t) => (
          <button key={t.key} type="button" className="ck-choice" onClick={() => onPick(t.items)}>
            <Icon name={{ ve_sinh: 'droplet', pha_che: 'cup-hot', phuc_vu: 'people' }[t.key] || 'list-check'} />
            <b>{t.label}</b>
            <small>{t.items.length} mục</small>
          </button>
        ))}
        <button type="button" className="ck-choice" onClick={() => onPick([])}>
          <Icon name="pencil-square" />
          <b>Tự soạn</b>
          <small>danh sách trống</small>
        </button>
      </div>
      <button type="button" className="btn small ghost" onClick={onCancel}>Hủy</button>
    </div>
  );
}

/** Soạn checklist: mỗi dòng 1 mục */
export function ChecklistEditor({ initial, onSave, onCancel, onDelete }) {
  const [text, setText] = useState(initial.join('\n'));
  const [err, setErr] = useState('');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  return (
    <form
      className="ck-editor"
      onSubmit={async (e) => {
        e.preventDefault();
        setErr('');
        try {
          await onSave(lines);
        } catch (x) {
          setErr(x.message);
        }
      }}
    >
      <label className="small">Mỗi dòng là 1 mục cần tích ({lines.length} mục)</label>
      <textarea rows={Math.min(16, Math.max(6, lines.length + 2))} value={text} onChange={(e) => setText(e.target.value)} placeholder={'vd Bồn cầu sạch, không ố vàng\nSàn khô, không rác'} autoFocus />
      {err && <div className="error">{err}</div>}
      <div className="seg">
        <button className="btn primary small" disabled={!lines.length}>Lưu checklist</button>
        <button type="button" className="btn ghost small" onClick={onCancel}>Hủy</button>
        {onDelete && <button type="button" className="btn small danger" onClick={onDelete}><Icon name="trash" /> Bỏ checklist</button>}
      </div>
    </form>
  );
}

/** Checklist của nhóm khung (dùng chung cho cả nhóm) */
export function GroupChecklist({ group: g, reload, editing, setEditing }) {
  const save = async (items) => {
    await api(`/slot-groups/${g.key}/checklist`, { method: 'PUT', body: { items } });
    setEditing(null);
    reload();
  };
  if (editing === 'pick') return <ChecklistPicker onPick={(items) => setEditing({ items })} onCancel={() => setEditing(null)} />;
  if (editing) {
    return (
      <ChecklistEditor
        initial={editing.items}
        onCancel={() => setEditing(null)}
        onSave={save}
        onDelete={g.checklist.length ? () => confirm('Bỏ checklist của khung này?') && save([]) : null}
      />
    );
  }
  if (!g.checklist.length) return null;
  return (
    <div className="ck-view">
      <div className="ck-view-head">
        <Icon name="list-check" /> <b className="grow">Checklist ({g.checklist.length} mục)</b>
        <button className="btn small ghost" onClick={() => setEditing({ items: g.checklist.map((c) => c.text) })}>Sửa</button>
      </div>
      <ol>
        {g.checklist.map((c) => <li key={c.id}>{c.text}</li>)}
      </ol>
    </div>
  );
}
