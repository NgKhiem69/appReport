// Trang Tôi: ảnh, thông tin của mình, đổi mã PIN, liên kết Zalo, đăng xuất. Quản lý có thêm lối vào các trang quản lý
import { useState } from 'react';
import { dateVN, ROLE_LABEL } from '../../core/api.js';
import { useAuth } from '../../core/App.jsx';
import { Icon } from '../../core/Icon.jsx';
import { AvatarEditor } from '../../core/Avatar.jsx';
import InfoRows from '../../core/InfoRows.jsx';
import PageLinks from '../../core/shell/PageLinks.jsx';
import { managePages } from '../../core/shell/nav.js';
import InfoSheet from './InfoSheet.jsx';
import PinSheet from './PinSheet.jsx';
import ZaloLinkSheet from './ZaloLinkSheet.jsx';
import { t } from '../../core/lang/index.js';
import './auth.css';

const ACTIONS = [
  ['info', 'pencil', t('Sửa thông tin cá nhân')],
  ['pin', 'key', t('Đổi mã PIN')],
  ['zalo', 'chat-dots', t('Hỏi trợ lý AI trên Zalo')],
];

export default function Account() {
  const { user, setUser, logout } = useAuth();
  const manage = managePages(user);
  const [sheet, setSheet] = useState(''); // '' | 'info' | 'pin' | 'zalo'
  const [note, setNote] = useState('');
  const done = (text) => {
    setSheet('');
    setNote(text);
  };

  return (
    <div className="account">
      <div className="card account-me">
        <AvatarEditor user={user} size={84} onChange={(nu) => setUser({ ...user, avatar: nu.avatar })} />
        <h2>{user.name}</h2>
        <span className="muted">{user.branch_name || t('Tất cả chi nhánh')}, {user.roles.map((r) => ROLE_LABEL[r]).join(', ')}</span>
      </div>

      {manage.length > 0 && (
        <section className="only-phone account-manage">
          <h2 className="section">{t('Quản lý quán')}</h2>
          <PageLinks pages={manage} />
        </section>
      )}

      <section className="account-actions">
        <h2 className="section">{t('Tài khoản')}</h2>
        {note && <div className="ok">{note}</div>}
        <div className="card rows">
          {ACTIONS.map(([key, icon, label]) => (
            <button key={key} onClick={() => { setNote(''); setSheet(key); }}><Icon name={icon} /><span className="grow">{label}</span><Icon name="chevron-right" /></button>
          ))}
        </div>
        <button className="btn danger account-out" onClick={() => confirm(t('Đăng xuất khỏi app?')) && logout()}><Icon name="box-arrow-right" /> {t('Đăng xuất')}</button>
      </section>

      <section className="account-info">
        <h2 className="section">{t('Thông tin')}</h2>
        <InfoRows
          rows={[
            ['telephone', t('Số điện thoại đăng nhập'), user.phone],
            ['envelope', 'Gmail', user.email],
            ['cake2', t('Ngày sinh'), dateVN(user.birthday)],
            ['geo-alt', t('Địa chỉ'), user.address],
          ]}
        />
        <p className="muted small">{t('Số điện thoại, vai trò và chi nhánh do quản lý thay đổi.')}</p>
      </section>

      {sheet === 'info' && <InfoSheet onClose={() => setSheet('')} onDone={done} />}
      {sheet === 'pin' && <PinSheet onClose={() => setSheet('')} onDone={done} />}
      {sheet === 'zalo' && <ZaloLinkSheet onClose={() => setSheet('')} />}
    </div>
  );
}
