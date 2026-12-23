// Thẻ 1 chi nhánh: chọn nhóm Zalo nhận tin và bật / tắt từng loại tin. Đổi gì là lưu ngay
import { useEffect, useState } from 'react';
import { api } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { Field, Toggle, useSave } from '../../core/Form.jsx';
import { useAuth } from '../../core/App.jsx';
import { bookOn } from '../../core/books.js';
import { t } from '../../core/lang/index.js';

// Phần tử thứ 3: loại tin của sổ nào, sổ đó tắt thì ẩn công tắc
const KINDS = [
  ['zalo_notify_open', t('Gửi tin kèm mã QR khi đến giờ báo cáo')],
  ['zalo_notify_remind', t('Nhắc khi quá hạn, báo khi hết giờ không có ảnh')],
  ['zalo_notify_result', t('Báo kết quả duyệt')],
  ['zalo_notify_cash', t('Báo khi chốt ca bị lệch hoặc cần sửa'), ['cash']],
  ['zalo_notify_stock', t('Mời ghi sổ tồn lúc 23:00, báo khi sổ có chỗ sai'), ['bar', 'quay']],
];

export default function BranchNotify({ branch, groups, connected, reload }) {
  const { user } = useAuth();
  const kinds = KINDS.filter(([, , books]) => !books || books.some((k) => bookOn(user, k, branch.id)));
  const [v, setV] = useState(branch);
  const [note, setNote] = useState('');
  const { busy, err, run } = useSave();
  useEffect(() => setV(branch), [branch]);

  // Hiện thay đổi ngay cho mượt, máy chủ báo lỗi thì trả lại như cũ
  const change = async (patch, body = patch) => {
    setNote('');
    setV({ ...v, ...patch });
    const saved = await run(() => api('/zalo/branches/' + branch.id, { method: 'PUT', body }));
    if (saved) setNote(t('Đã lưu.'));
    else setV(branch);
    reload();
  };
  const pickGroup = (id) => {
    const g = groups.find((x) => x.id === id);
    change({ zalo_group_id: g?.id || null, zalo_group_name: g?.name || null }, { group_id: g?.id || null, group_name: g?.name || null });
  };
  const test = async () => {
    setNote('');
    if (await run(() => api(`/zalo/branches/${branch.id}/test`, { method: 'POST' }))) setNote(t('Đã gửi tin thử vào nhóm.'));
    reload();
  };
  const missing = v.zalo_group_id && !groups.some((g) => g.id === v.zalo_group_id);

  return (
    <div className="card">
      <h3>{branch.name}</h3>
      <Field label={t('Nhóm nhận tin')} hint={!connected && t('Kết nối Zalo để chọn nhóm.')}>
        <select value={v.zalo_group_id || ''} disabled={!connected || busy} onChange={(e) => e.target.value !== v.zalo_group_id && pickGroup(e.target.value)}>
          <option value="">{connected ? t('Không gửi') : t('Chưa chọn')}</option>
          {missing && <option value={v.zalo_group_id}>{v.zalo_group_name || v.zalo_group_id}{connected && groups.length > 0 && t(' (không thấy trong danh sách)')}</option>}
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.total} {t('thành viên)')}</option>)}
        </select>
      </Field>
      <div className="toggles">
        {kinds.map(([k, label]) => <Toggle key={k} on={v[k]} disabled={busy} onChange={(on) => change({ [k]: on })}>{label}</Toggle>)}
      </div>
      <div className="save-line">
        <button className="btn" disabled={busy || !connected || !v.zalo_group_id} onClick={test}><Icon name="send" /> {t('Gửi tin thử')}</button>
        <span role="status" className={err ? 'text-red' : 'text-green'}>{err || note}</span>
      </div>
    </div>
  );
}
