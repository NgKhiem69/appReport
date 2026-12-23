// Trang Nhân viên: tìm, lọc theo vai trò, bấm vào 1 người để xem hồ sơ. Quản trị quản lý chi nhánh ở cuối trang
import { useEffect, useMemo, useState } from 'react';
import { api, ROLE_LABEL } from '../../core/api.js';
import { useAuth, isAdmin } from '../../core/App.jsx';
import { Icon } from '../../core/Icon.jsx';
import { Avatar } from '../../core/Avatar.jsx';
import Sheet from '../../core/Sheet.jsx';
import { Toggle } from '../../core/Form.jsx';
import StaffForm from './staff/StaffForm.jsx';
import StaffProfile, { RoleTags } from './staff/StaffProfile.jsx';
import Branches from './staff/Branches.jsx';
import { t } from '../../core/lang/index.js';
import './manage.css';

/** Bỏ dấu và chữ hoa để gõ "khiem" vẫn tìm ra "Khiêm" */
const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

export default function ManageStaff() {
  const { user, setUser } = useAuth();
  const admin = isAdmin(user);
  const [users, setUsers] = useState(null);
  const [branches, setBranches] = useState([]);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState(null); // id đang xem hồ sơ
  const [search, setSearch] = useState('');
  const [branch, setBranch] = useState('');
  const [role, setRole] = useState('');
  const [showLeft, setShowLeft] = useState(false);
  const [err, setErr] = useState('');

  const reload = () => {
    api('/users').then((d) => setUsers(d.users)).catch((e) => setErr(e.message));
    api('/branches').then((d) => setBranches(d.branches)).catch((e) => setErr(e.message));
  };
  useEffect(reload, []);

  const list = useMemo(() => {
    const s = plain(search.trim());
    return (users || []).filter(
      (u) =>
        (showLeft || u.active) &&
        (!branch || String(u.branch_id) === branch) &&
        (!role || u.roles.includes(role)) &&
        (!s || [u.name, u.phone, u.email].some((x) => plain(x).includes(s))),
    );
  }, [users, search, branch, role, showLeft]);
  const openUser = users?.find((u) => u.id === open);
  const left = (users || []).filter((u) => !u.active).length;

  return (
    <>
      <div className="page-tools">
        <input type="search" placeholder={t('Tìm tên, số điện thoại, Gmail')} aria-label={t('Tìm nhân viên')} value={search} onChange={(e) => setSearch(e.target.value)} />
        {branches.length > 1 && (
          <select value={branch} aria-label={t('Chi nhánh')} onChange={(e) => setBranch(e.target.value)}>
            <option value="">{t('Mọi chi nhánh')}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
        <button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus-lg" /> {t('Thêm nhân viên')}</button>
      </div>
      <div className="days filter-row">
        {[['', t('Tất cả')], ...Object.entries(ROLE_LABEL)].map(([k, l]) => (
          <button key={k} className={'chip' + (role === k ? ' on' : '')} aria-pressed={role === k} onClick={() => setRole(k)}>{l}</button>
        ))}
      </div>
      {err && <div className="error">{err}</div>}

      {!users ? (
        !err && <div className="muted">{t('Đang tải…')}</div>
      ) : (
        <div className="staff-grid">
          {list.map((u) => (
            <button key={u.id} className={'card staff-card' + (u.active ? '' : ' left')} onClick={() => setOpen(u.id)}>
              <Avatar user={u} size={50} />
              <span className="grow">
                <b>{u.name}</b>
                <small>{u.active ? u.phone : t('Đã nghỉ')}{branches.length > 1 && `, ${u.branch_name || t('Mọi chi nhánh')}`}</small>
                <RoleTags roles={u.roles} />
              </span>
              <Icon name="chevron-right" />
            </button>
          ))}
          {!list.length && <p className="muted">{t('Không tìm thấy ai.')}</p>}
        </div>
      )}
      {left > 0 && <div className="narrow"><Toggle on={showLeft} onChange={setShowLeft}>{t('Hiện người đã nghỉ (')}{left})</Toggle></div>}

      {admin && users && <Branches branches={branches} users={users} reload={reload} />}

      {adding && (
        <NewStaff
          branches={branches}
          admin={admin}
          branchId={user.branch_id || branches[0]?.id || null}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            reload();
          }}
        />
      )}
      {openUser && (
        <StaffProfile
          u={openUser}
          me={user}
          branches={branches}
          admin={admin}
          onClose={() => setOpen(null)}
          onSaved={(nu) => {
            setUsers((all) => all.map((x) => (x.id === nu.id ? nu : x)));
            if (nu.id === user.id) setUser({ ...user, name: nu.name, avatar: nu.avatar, email: nu.email, birthday: nu.birthday, address: nu.address });
          }}
        />
      )}
    </>
  );
}

function NewStaff({ branches, admin, branchId, onClose, onSaved }) {
  const [dirty, setDirty] = useState(false);
  return (
    <Sheet title={t('Thêm nhân viên')} onClose={onClose} dirty={dirty}>
      <StaffForm
        initial={{ name: '', phone: '', roles: ['barista'], branch_id: branchId }}
        branches={branches}
        admin={admin}
        onDirty={setDirty}
        onSave={async (body) => {
          await api('/users', { method: 'POST', body });
          onSaved();
        }}
      />
    </Sheet>
  );
}
