// Checklist của khung: chọn mẫu (vệ sinh, pha chế, phục vụ), quản lý thêm / sửa / sắp xếp / xóa việc
import { useEffect, useRef, useState } from 'react';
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
      <div className="muted small">Chọn mẫu để bắt đầu, sau đó thêm / bớt mục tùy ý:</div>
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

/** Ô chữ tự cao theo nội dung (để đọc trọn câu trên điện thoại) */
const autoGrow = (el) => {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 2 + 'px';
};

/** Soạn checklist: quản lý thêm / sửa / xóa / đổi thứ tự từng mục */
export function ChecklistEditor({ initial, onSave, onCancel, onDelete }) {
  const [list, setList] = useState(initial.map((text, i) => ({ k: i + '-' + text, text })));
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const addInput = useRef(null);

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    if (list.some((x) => x.text.trim() === text)) return setErr('Mục này đã có trong danh sách');
    setErr('');
    setList((l) => [...l, { k: Date.now() + text, text }]);
    setDraft('');
    addInput.current?.focus();
  };
  const edit = (i, text) => setList((l) => l.map((x, j) => (j === i ? { ...x, text } : x)));
  const remove = (i) => setList((l) => l.filter((_, j) => j !== i));
  const move = (i, d) =>
    setList((l) => {
      const n = [...l];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });
  const items = list.map((x) => x.text.trim()).filter(Boolean);

  return (
    <div className="ck-editor">
      <div className="ck-editor-head">
        <Icon name="list-check" /> <b className="grow">Checklist ({items.length} mục)</b>
      </div>
      <div className="muted small">Nhân viên sẽ tích các mục đã làm khi nộp báo cáo. Mục chưa tích sẽ báo quản lý.</div>
      {list.map((x, i) => (
        <div key={x.k} className="ck-edit-row">
          <span className="num">{i + 1}</span>
          <textarea
            rows={1}
            ref={autoGrow}
            value={x.text}
            maxLength={160}
            onChange={(e) => {
              edit(i, e.target.value.replace(/\n/g, ' '));
              autoGrow(e.target);
            }}
          />
          <button type="button" className="icon-btn" title="Lên" disabled={i === 0} onClick={() => move(i, -1)}><Icon name="arrow-up" /></button>
          <button type="button" className="icon-btn" title="Xuống" disabled={i === list.length - 1} onClick={() => move(i, 1)}><Icon name="arrow-down" /></button>
          <button type="button" className="icon-btn danger" title="Xóa mục" onClick={() => remove(i)}><Icon name="trash" /></button>
        </div>
      ))}
      {!list.length && <div className="muted small">Chưa có mục nào – gõ mục đầu tiên bên dưới.</div>}
      <div className="ck-add-row">
        <input
          ref={addInput}
          value={draft}
          maxLength={160}
          placeholder="Thêm mục, vd: Sàn khô, không rác"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          autoFocus={!list.length}
        />
        <button type="button" className="btn small" disabled={!draft.trim()} onClick={add}>
          <Icon name="plus-lg" /> Thêm
        </button>
      </div>
      {err && <div className="error small">{err}</div>}
      <div className="seg">
        <button
          type="button"
          className="btn primary small"
          disabled={busy || !items.length}
          onClick={async () => {
            setBusy(true);
            setErr('');
            try {
              await onSave(draft.trim() && !items.includes(draft.trim()) ? [...items, draft.trim()] : items);
            } catch (x) {
              setErr(x.message);
              setBusy(false);
            }
          }}
        >
          {busy ? 'Đang lưu…' : 'Lưu checklist'}
        </button>
        <button type="button" className="btn ghost small" onClick={onCancel}>Hủy</button>
        {onDelete && <button type="button" className="btn small danger" onClick={onDelete}><Icon name="trash" /> Bỏ checklist</button>}
      </div>
    </div>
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
        <button className="btn small ghost" onClick={() => setEditing({ items: g.checklist.map((c) => c.text) })}>
          <Icon name="pencil" /> Sửa / thêm mục
        </button>
      </div>
      <ol>
        {g.checklist.map((c) => <li key={c.id}>{c.text}</li>)}
      </ol>
    </div>
  );
}
