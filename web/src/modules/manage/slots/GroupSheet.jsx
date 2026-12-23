// Bảng thêm / sửa nhóm khung: tên, ai phụ trách, chụp lúc nào trong ca. Máy chủ tự tạo khung cho cả 4 ca
import { useState } from 'react';
import { ROLE_LABEL, STAFF_ROLES } from '../../../core/api.js';
import Sheet from '../../../core/Sheet.jsx';
import { Field, Picks, useSave } from '../../../core/Form.jsx';
import { t } from '../../../core/lang/index.js';

// Giờ nhận ảnh của mỗi mốc, lấy ca 18h–24h làm ví dụ
const MOMENTS = [
  ['dau', t('Đầu ca'), t('vd 18:00')],
  ['giua', t('Giữa ca'), t('vd 21:00')],
  ['cuoi', t('Cuối ca'), t('vd 23:45')],
];

export default function GroupSheet({ group, onSave, onClose }) {
  const [initial] = useState(group ? { name: group.name, role: group.role, moments: group.moments } : { name: '', role: 'barista', moments: ['dau', 'cuoi'] });
  const [v, setV] = useState(initial);
  const { busy, err, run } = useSave();
  return (
    <Sheet title={group ? t('Sửa khung') : t('Thêm khung')} onClose={onClose} dirty={JSON.stringify(v) !== JSON.stringify(initial)}>
      <form className="sheet-form" onSubmit={(e) => { e.preventDefault(); run(() => onSave({ ...v, name: v.name.trim() })); }}>
        <Field label={t('Tên khung')}>
          <input value={v.name} placeholder={t('vd Pha chế')} autoFocus={!group} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Picks label={t('Ai phụ trách')} options={STAFF_ROLES.map((r) => [r, ROLE_LABEL[r]])} value={v.role} onPick={(role) => setV({ ...v, role })} />
        <Picks label={t('Chụp lúc nào trong mỗi ca')} options={MOMENTS} value={v.moments} onPick={(moments) => setV({ ...v, moments })} />
        <div className="notice warn">
          {v.moments.length
            ? t`Tự tạo ${v.moments.length * 4} khung mỗi ngày cho 4 ca. Mỗi khung nhận ảnh 15 phút rồi khóa.`
            : t('Chọn ít nhất một thời điểm chụp.')}
        </div>
        {err && <div className="error">{err}</div>}
        <button className="btn primary" disabled={busy || !v.name.trim() || !v.moments.length}>{busy ? t('Đang lưu…') : t('Lưu')}</button>
      </form>
    </Sheet>
  );
}
