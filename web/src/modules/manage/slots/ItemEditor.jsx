// Sửa 1 hạng mục ảnh: tên, tiêu chí cho AI, ảnh mẫu
import { useRef, useState } from 'react';

export default function ItemEditor({ item, onSave, onDelete, onCancel }) {
  const [title, setTitle] = useState(item?.title || '');
  const [criteria, setCriteria] = useState(item?.criteria || '');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(item?.sample_url || '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef();

  const pick = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const save = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const form = new FormData();
      form.append('title', title);
      form.append('criteria', criteria);
      if (file) form.append('sample', file);
      await onSave(form);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="item-editor" onSubmit={save}>
      <div className="sample-pick" onClick={() => ref.current.click()}>
        {preview ? <img src={preview} alt="" /> : <span>+ Ảnh mẫu</span>}
      </div>
      <input ref={ref} type="file" accept="image/*" hidden onChange={pick} />
      <div className="grow">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tên hạng mục, vd Bồn rửa" />
        <textarea value={criteria} onChange={(e) => setCriteria(e.target.value)} placeholder="Tiêu chí cho AI và nhân viên, vd: bồn khô, không còn ly bẩn, khăn gấp gọn" />
        {err && <div className="error">{err}</div>}
        <div className="seg">
          <button className="btn small primary" disabled={busy || !title.trim()}>
            {busy ? 'Đang lưu…' : 'Lưu'}
          </button>
          {onCancel && (
            <button type="button" className="btn small ghost" onClick={onCancel}>
              Hủy
            </button>
          )}
          {onDelete && (
            <button type="button" className="btn small danger" onClick={onDelete}>
              Xóa
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
