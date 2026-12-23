// Bảng thêm / sửa 1 ảnh phải chụp: ảnh mẫu, tên, thế nào là đạt
import { useEffect, useState } from 'react';
import { Icon } from '../../../core/Icon.jsx';
import Sheet from '../../../core/Sheet.jsx';
import { Field, useSave } from '../../../core/Form.jsx';
import { t } from '../../../core/lang/index.js';

export default function ItemSheet({ item, onSave, onDelete, deleteNote, onClose }) {
  const [title, setTitle] = useState(item?.title || '');
  const [criteria, setCriteria] = useState(item?.criteria || '');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(item?.sample_url || '');
  const { busy, err, run } = useSave();
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const save = (e) => {
    e.preventDefault();
    const form = new FormData();
    form.append('title', title.trim());
    form.append('criteria', criteria);
    if (file) form.append('sample', file);
    run(() => onSave(form));
  };

  return (
    <Sheet
      title={item ? t('Sửa ảnh phải chụp') : t('Thêm ảnh phải chụp')}
      onClose={onClose}
      dirty={!!file || title !== (item?.title || '') || criteria !== (item?.criteria || '')}
    >
      <form className="sheet-form" onSubmit={save}>
        <label className="sample">
          {preview && <img src={preview} alt={t('Ảnh mẫu')} />}
          <span><Icon name="image" /> {preview ? t('Đổi ảnh mẫu') : t('Chọn ảnh mẫu')}</span>
          <input type="file" accept="image/*" aria-label={t('Ảnh mẫu')} onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0])} />
        </label>
        {item?.sample_owner && !file && <p className="muted small">{t('Ảnh mẫu của')} {item.sample_owner}</p>}
        <Field label={t('Tên')}><input value={title} placeholder={t('vd Bồn rửa')} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label={t('Thế nào là đạt')} hint={t('AI và nhân viên cùng dựa vào phần này.')}>
          <textarea rows={3} value={criteria} placeholder={t('vd bồn khô, không còn ly bẩn, khăn gấp gọn')} onChange={(e) => setCriteria(e.target.value)} />
        </Field>
        {err && <div className="error">{err}</div>}
        <button className="btn primary" disabled={busy || !title.trim()}>{busy ? t('Đang lưu…') : t('Lưu')}</button>
        {item && (
          <button type="button" className="btn danger" disabled={busy} onClick={() => confirm(t`Xóa "${item.title}" và ảnh mẫu${deleteNote}?`) && run(onDelete)}>
            <Icon name="trash" /> {t('Xóa ảnh này')}
          </button>
        )}
      </form>
    </Sheet>
  );
}
