// Form tạo / sửa nhóm khung: tên, vai trò, đầu ca / cuối ca
import { useState } from 'react';
import { ROLE_LABEL, STAFF_ROLES } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';

// Giờ nhận ảnh của mỗi mốc, lấy ca 18h–24h làm ví dụ
export const MOMENTS = [
  ['dau', 'Đầu ca', '18h00–18h15'],
  ['giua', 'Giữa ca', '21h00–21h15'],
  ['cuoi', 'Cuối ca', '23h45–24h00'],
];

/** Thêm / sửa nhóm khung: nhập tên, vai trò, chọn đầu / giữa / cuối ca → hệ thống tự tạo khung cho cả 4 ca */
export default function GroupForm({ initial, onSave, onCancel, isNew }) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const toggleMoment = (m) => setV({ ...v, moments: v.moments.includes(m) ? v.moments.filter((x) => x !== m) : [...v.moments, m] });
  const count = v.moments.length * 4;

  const save = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await onSave({ ...v, name: v.name.trim() });
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form-grid" onSubmit={save}>
      <div className="span2">
        <label>Tên khung</label>
        <input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="vd Pha chế" autoFocus={isNew} />
      </div>
      <div className="span2">
        <label>Nhân viên phụ trách</label>
        <div className="days">
          {STAFF_ROLES.map((r) => (
            <button
              type="button"
              key={r}
              className={'chip' + (v.role === r ? ' on' : '')}
              onClick={() => setV({ ...v, role: r })}
            >
              {ROLE_LABEL[r]}
            </button>
          ))}
        </div>
      </div>
      <div className="span2">
        <label>Khung xuất hiện lúc nào trong mỗi ca</label>
        <div className="days">
          {MOMENTS.map(([m, l, eg]) => (
            <button type="button" key={m} className={'chip moment' + (v.moments.includes(m) ? ' on' : '')} onClick={() => toggleMoment(m)}>
              <b>{l}</b>
              <span>vd ca 18h–24h: {eg}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="span2 preview-slots">
        <Icon name="magic" /> Tự tạo <b>{count} khung</b> “{v.name.trim() || '…'}” cho 4 ca 00h–06h, 06h–12h, 12h–18h, 18h–24h, ngày nào cũng có. Mỗi
        khung nhận ảnh 15 phút, hết giờ là khóa. AI đọc giờ in trên ảnh để kiểm tra có đúng giờ quy định không. Hạng mục + ảnh mẫu dùng chung
        cho cả {count} khung.
      </div>
      {err && <div className="error span2">{err}</div>}
      <div className="span2 seg">
        <button className="btn primary" disabled={busy || !v.name.trim()}>
          {isNew ? 'Tạo khung' : 'Lưu'}
        </button>
        {onCancel && (
          <button type="button" className="btn ghost" onClick={onCancel}>
            Hủy
          </button>
        )}
      </div>
    </form>
  );
}
