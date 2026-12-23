// Kiến thức riêng của quán mà AI được dùng để trả lời. Bấm vào 1 mục để sửa hoặc xóa
import { useState } from 'react';
import { api } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import Sheet from '../../core/Sheet.jsx';
import { Field, useSave } from '../../core/Form.jsx';
import { t } from '../../core/lang/index.js';

const SHORT = 8; // nhiều hơn số này thì hiện ô tìm và nút xem hết

export default function Knowledge({ items, setItems, branches, admin }) {
  const [open, setOpen] = useState(null); // null | 'new' | mục đang sửa
  const [find, setFind] = useState('');
  const [all, setAll] = useState(false);
  const word = find.trim().toLowerCase();
  const found = word ? items.filter((k) => (k.title + ' ' + k.content).toLowerCase().includes(word)) : items;
  const shown = all || word ? found : found.slice(0, SHORT);
  return (
    <>
      <h2 className="section">{t('Kiến thức cho AI')}<small>{t`${items.length} mục`}</small></h2>
      <p className="muted page-hint">{t('AI đã biết cách dùng app. Thêm ở đây quy định riêng của quán: đồng phục, xin nghỉ, xử lý sự cố, công thức.')}</p>
      <button className="btn primary" onClick={() => setOpen('new')}><Icon name="plus-lg" /> {t('Thêm kiến thức')}</button>
      {items.length > SHORT && <input type="search" className="on-page" placeholder={t('Tìm trong kiến thức')} aria-label={t('Tìm trong kiến thức')} value={find} onChange={(e) => setFind(e.target.value)} />}
      {items.length > 0 && (
        <div className="card rows">
          {shown.map((k) => {
            const locked = !admin && !k.branch_id; // kiến thức chung mọi chi nhánh do quản trị sửa
            return (
              <button key={k.id} disabled={locked} onClick={() => setOpen(k)}>
                <span className="grow">
                  <b>{k.title}</b>
                  <small className="two-lines">{k.content}</small>
                  {locked ? <small>{t('Dùng chung, quản trị sửa')}</small> : admin && branches.length > 1 && <small>{k.branch_name || t('Mọi chi nhánh')}</small>}
                </span>
                {!locked && <Icon name="pencil" />}
              </button>
            );
          })}
          {!found.length && <p className="muted">{t('Không tìm thấy mục nào.')}</p>}
          {shown.length < found.length && <button className="link rows-more" onClick={() => setAll(true)}>{t('Xem cả')} {t`${found.length} mục`}</button>}
        </div>
      )}
      {open && <KnowledgeSheet item={open === 'new' ? null : open} branches={branches} admin={admin} onClose={() => setOpen(null)} onDone={(list) => { setItems(list); setOpen(null); }} />}
    </>
  );
}

function KnowledgeSheet({ item, branches, admin, onClose, onDone }) {
  const [initial] = useState({ title: item?.title || '', content: item?.content || '', branch_id: item?.branch_id || null });
  const [v, setV] = useState(initial);
  const { busy, err, run } = useSave();
  const path = '/assistant/knowledge' + (item ? '/' + item.id : '');
  const send = (method, body) => run(async () => onDone((await api(path, { method, body })).items));
  return (
    <Sheet title={item ? t('Sửa kiến thức') : t('Thêm kiến thức')} onClose={onClose} dirty={JSON.stringify(v) !== JSON.stringify(initial)}>
      <form className="sheet-form" onSubmit={(e) => { e.preventDefault(); send(item ? 'PUT' : 'POST', v); }}>
        <Field label={t('Tiêu đề')}><input value={v.title} maxLength={120} placeholder={t('vd Quy định đồng phục')} autoFocus={!item} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
        <Field label={t('Nội dung AI cần biết')}><textarea rows={8} maxLength={4000} value={v.content} onChange={(e) => setV({ ...v, content: e.target.value })} /></Field>
        {admin && branches.length > 1 && (
          <Field label={t('Dùng cho')}>
            <select value={v.branch_id || ''} onChange={(e) => setV({ ...v, branch_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">{t('Mọi chi nhánh')}</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
        )}
        {item?.editor && <p className="muted small">{t('Người sửa gần nhất:')} {item.editor}</p>}
        {err && <div className="error">{err}</div>}
        <button className="btn primary" disabled={busy || !v.title.trim() || !v.content.trim()}>{busy ? t('Đang lưu…') : t('Lưu')}</button>
        {item && <button type="button" className="btn danger" disabled={busy} onClick={() => confirm(t`Xóa "${item.title}"?`) && send('DELETE')}><Icon name="trash" /> {t('Xóa')}</button>}
      </form>
    </Sheet>
  );
}
