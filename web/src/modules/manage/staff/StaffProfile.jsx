// Hồ sơ 1 nhân viên: ảnh, liên hệ, vai trò. Bấm Sửa thì chính bảng này đổi thành form
import { useState } from 'react';
import { api, dateVN, ROLE_LABEL } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import { Avatar, AvatarEditor } from '../../../core/Avatar.jsx';
import Sheet from '../../../core/Sheet.jsx';
import InfoRows from '../../../core/InfoRows.jsx';
import StaffForm from './StaffForm.jsx';
import { t } from '../../../core/lang/index.js';

export const RoleTags = ({ roles }) => (
  <span className="role-tags">
    {roles.map((r) => <span key={r} className={'badge ' + (r === 'admin' || r === 'manager' ? 'green' : 'gray')}>{ROLE_LABEL[r]}</span>)}
  </span>
);

const created = (at) => at && new Date(at.replace(' ', 'T') + 'Z').toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });

export default function StaffProfile({ u, me, branches, admin, onClose, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [note, setNote] = useState('');
  const save = async (body) => {
    const d = await api('/users/' + u.id, { method: 'PUT', body });
    onSaved({ ...u, ...d.user });
    setNote(body.reset_pin ? t('Đã đặt lại mã PIN.') : t('Đã lưu.'));
    setEditing(false);
    setDirty(false);
  };

  if (editing) {
    return (
      <Sheet key="edit" title={t('Sửa thông tin')} onClose={() => { setEditing(false); setDirty(false); }} dirty={dirty}>
        <StaffForm initial={u} branches={branches} admin={admin} onSave={save} onDirty={setDirty} />
      </Sheet>
    );
  }
  return (
    <Sheet key="view" title={t('Hồ sơ nhân viên')} onClose={onClose}>
      <div className="profile-top">
        {u.can_edit || u.id === me.id ? <AvatarEditor user={u} onChange={(nu) => onSaved({ ...u, ...nu })} /> : <Avatar user={u} size={96} />}
        <h2>{u.name}</h2>
        {!u.active && <span className="badge red">{t('Đã nghỉ')}</span>}
        <RoleTags roles={u.roles} />
      </div>
      {note && <div className="ok">{note}</div>}
      <InfoRows
        rows={[
          ['telephone', t('Số điện thoại đăng nhập'), <a href={'tel:' + u.phone}>{u.phone}</a>],
          ['envelope', 'Gmail', u.email && <a href={'mailto:' + u.email}>{u.email}</a>],
          ['cake2', t('Ngày sinh'), dateVN(u.birthday)],
          ['geo-alt', t('Địa chỉ'), u.address],
          ['shop', t('Chi nhánh'), u.branch_name || t('Mọi chi nhánh')],
          ['chat-dots', t('Zalo để hỏi trợ lý AI'), u.zalo_linked ? t('Đã liên kết') : t('Chưa liên kết')],
          ['calendar3', t('Ngày tạo tài khoản'), created(u.created_at)],
        ]}
      />
      {u.can_edit ? (
        <button className="btn primary sheet-save" onClick={() => { setNote(''); setEditing(true); }}><Icon name="pencil" /> {t('Sửa thông tin')}</button>
      ) : (
        <p className="muted small">{t('Bạn chỉ xem được hồ sơ này.')}</p>
      )}
    </Sheet>
  );
}
