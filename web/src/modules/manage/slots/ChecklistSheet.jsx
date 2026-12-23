// Bảng soạn checklist của nhóm khung: bắt đầu từ mẫu có sẵn, thêm / sửa / đổi thứ tự / xóa từng việc
import { useEffect, useRef, useState } from 'react';
import { api } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import Sheet from '../../../core/Sheet.jsx';
import { useSave } from '../../../core/Form.jsx';
import { t, ts } from '../../../core/lang/index.js';

let nextKey = 0;
const toRows = (texts) => texts.map((text) => ({ k: ++nextKey, text }));

/** Ô chữ tự cao theo nội dung (để đọc trọn câu trên điện thoại) */
const autoGrow = (el) => {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 2 + 'px';
};

export default function ChecklistSheet({ title, initial, onSave, onClose }) {
  const [list, setList] = useState(() => toRows(initial));
  const [draft, setDraft] = useState('');
  const [note, setNote] = useState('');
  const [templates, setTemplates] = useState([]);
  const { busy, err, run } = useSave();
  const input = useRef(null);
  useEffect(() => {
    if (!initial.length) api('/checklist-templates').then((d) => setTemplates(d.templates)).catch(() => {});
  }, [initial.length]);

  const texts = list.map((x) => x.text.trim()).filter(Boolean);
  const add = () => {
    const text = draft.trim();
    if (!text) return;
    if (texts.includes(text)) return setNote(t('Việc này đã có trong danh sách.'));
    setNote('');
    setList([...list, ...toRows([text])]);
    setDraft('');
    input.current?.focus();
  };
  const move = (i, d) => {
    const next = [...list];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setList(next);
  };
  // Việc đang gõ dở mà chưa bấm + vẫn được lưu
  const all = draft.trim() && !texts.includes(draft.trim()) ? [...texts, draft.trim()] : texts;
  const save = () => {
    if (!all.length && !confirm(t('Bỏ checklist của khung này?'))) return;
    run(() => onSave(all));
  };

  return (
    <Sheet title={title} onClose={onClose} dirty={JSON.stringify(all) !== JSON.stringify(initial)}>
      <p className="muted sheet-lead">{t('Nhân viên tích từng việc khi gửi ảnh. Việc chưa tích sẽ báo quản lý.')}</p>
      {!list.length && templates.length > 0 && (
        <div className="field">
          {t('Bắt đầu từ mẫu có sẵn')}
          <div className="picks">
            {templates.map((x) => <button key={x.key} type="button" onClick={() => setList(toRows(x.items))}><span>{ts(x.label)}<small>{t`${x.items.length} việc`}</small></span></button>)}
          </div>
        </div>
      )}
      <div className="check-rows">
        {list.map((x, i) => (
          <div key={x.k} className="check-row">
            <textarea
              rows={1}
              ref={autoGrow}
              value={x.text}
              maxLength={160}
              aria-label={t('Việc ') + (i + 1)}
              onChange={(e) => setList(list.map((y) => (y.k === x.k ? { ...y, text: e.target.value.replace(/\n/g, ' ') } : y)))}
            />
            <button type="button" className="icon-btn" aria-label={t('Chuyển lên')} disabled={!i} onClick={() => move(i, -1)}><Icon name="arrow-up" /></button>
            <button type="button" className="icon-btn" aria-label={t('Chuyển xuống')} disabled={i === list.length - 1} onClick={() => move(i, 1)}><Icon name="arrow-down" /></button>
            <button type="button" className="icon-btn danger" aria-label={t('Xóa việc')} onClick={() => setList(list.filter((y) => y.k !== x.k))}><Icon name="trash" /></button>
          </div>
        ))}
        <form className="check-row" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <input ref={input} value={draft} maxLength={160} aria-label={t('Việc mới')} placeholder={t('Thêm việc, vd Sàn khô, không rác')} onChange={(e) => setDraft(e.target.value)} />
          <button className="icon-btn add" aria-label={t('Thêm việc')} disabled={!draft.trim()}><Icon name="plus-lg" /></button>
        </form>
      </div>
      {(note || err) && <div className="error">{note || err}</div>}
      <button className="btn primary sheet-save" disabled={busy || (!all.length && !initial.length)} onClick={save}>
        {busy ? t('Đang lưu…') : all.length || !initial.length ? t('Lưu checklist') : t('Bỏ checklist')}
      </button>
    </Sheet>
  );
}
