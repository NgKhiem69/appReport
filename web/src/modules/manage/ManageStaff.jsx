import { useEffect, useMemo, useState } from 'react';
import { api, ROLE_LABEL } from '../../core/api.js';
import { useAuth, isAdmin } from '../../core/App.jsx';
import { Icon } from '../../core/Icon.jsx';
import { Avatar, AvatarEditor } from '../../core/Avatar.jsx';

const last4 = (phone) => String(phone || '').replace(/\D/g, '').slice(-4);
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—');

/** 2001-05-20 → 20/05/2001 */
export const fmtBirthday = (d) => (d ? d.split('-').reverse().join('/') : '');

function UserForm({ initial, branches, admin, onSave, onCancel }) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const roleList = admin ? ['admin', 'manager', 'barista', 'server', 'cashier'] : ['manager', 'barista', 'server', 'cashier'];
  const toggle = (r) => setV({ ...v, roles: v.roles.includes(r) ? v.roles.filter((x) => x !== r) : [...v.roles, r] });

  const save = async (e, extra = {}) => {
    e?.preventDefault();
    setErr('');
    setMsg('');
    try {
      await onSave({ ...v, ...extra });
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <form className="form-grid" onSubmit={save}>
      <div>
        <label>Họ tên</label>
        <input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
      </div>
      <div>
        <label>Số điện thoại (đăng nhập)</label>
        <input inputMode="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value.trim() })} />
        <div className="muted small">Mật khẩu mặc định: {last4(v.phone) || '4 số cuối SĐT'}</div>
      </div>
      <div>
        <label>Gmail (không bắt buộc)</label>
        <input type="email" inputMode="email" placeholder="vd ten@gmail.com" value={v.email || ''} onChange={(e) => setV({ ...v, email: e.target.value })} />
      </div>
      {initial.id && (
        <>
          <div>
            <label>Ngày sinh</label>
            <input type="date" value={v.birthday || ''} onChange={(e) => setV({ ...v, birthday: e.target.value })} />
          </div>
          <div>
            <label>Địa chỉ</label>
            <input value={v.address || ''} maxLength={200} onChange={(e) => setV({ ...v, address: e.target.value })} />
          </div>
        </>
      )}
      {admin && (
        <div>
          <label>Chi nhánh</label>
          <select value={v.branch_id || ''} onChange={(e) => setV({ ...v, branch_id: e.target.value ? Number(e.target.value) : null })}>
            <option value="">— Không (quản trị) —</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="span2">
        <label>Vai trò <span className="muted small">– chọn được nhiều, vd vừa Pha chế vừa Thu ngân</span></label>
        <div className="days role-pick">
          {roleList.map((r) => (
            <button type="button" key={r} className={'chip' + (v.roles.includes(r) ? ' on' : '')} aria-pressed={v.roles.includes(r)} onClick={() => toggle(r)}>
              <Icon name={v.roles.includes(r) ? 'check-square-fill' : 'square'} /> {ROLE_LABEL[r]}
            </button>
          ))}
        </div>
        {v.roles.length > 1 && (
          <div className="muted small">
            Nhận báo cáo, sổ và thông báo của cả {v.roles.length} vai trò: {v.roles.map((r) => ROLE_LABEL[r]).join(', ')}.
          </div>
        )}
      </div>
      {initial.id && (
        <label className="check span2">
          <input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} /> Đang làm việc
        </label>
      )}
      {err && <div className="error span2">{err}</div>}
      {msg && <div className="ok span2">{msg}</div>}
      <div className="span2 seg">
        <button className="btn primary">Lưu</button>
        {initial.id && (
          <button
            type="button"
            className="btn ghost"
            onClick={async () => {
              if (!confirm(`Đặt lại mật khẩu của ${v.name} về ${last4(v.phone)}?`)) return;
              await save(null, { reset_pin: true });
            }}
          >
            Đặt lại mật khẩu (4 số cuối SĐT)
          </button>
        )}
        <button type="button" className="btn ghost" onClick={onCancel}>
          Hủy
        </button>
      </div>
    </form>
  );
}

const RoleChips = ({ roles }) => (
  <div className="role-chips">
    {roles.map((r) => (
      <span key={r} className={'role-chip ' + r}>{ROLE_LABEL[r]}</span>
    ))}
  </div>
);

/** Hồ sơ nhân viên: ảnh, liên hệ, chi nhánh, sửa thông tin */
function Profile({ u, me, branches, admin, onClose, onSaved }) {
  const [editing, setEditing] = useState(false);
  const canAvatar = u.can_edit || u.id === me.id;
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="profile-overlay" onClick={onClose}>
      <div className="profile" role="dialog" aria-label={'Hồ sơ ' + u.name} onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn close" title="Đóng" onClick={onClose}><Icon name="x-lg" /></button>
        <div className="profile-head">
          {canAvatar ? <AvatarEditor user={u} onChange={(nu) => onSaved({ ...u, ...nu })} /> : <Avatar user={u} size={96} />}
          <h2>{u.name}</h2>
          {!u.active && <span className="badge gray">Đã nghỉ</span>}
          <RoleChips roles={u.roles} />
        </div>
        {editing ? (
          <UserForm
            initial={u}
            branches={branches}
            admin={admin}
            onCancel={() => setEditing(false)}
            onSave={async (body) => {
              const d = await api('/users/' + u.id, { method: 'PUT', body });
              setEditing(false);
              onSaved({ ...u, ...d.user });
            }}
          />
        ) : (
          <>
            <div className="info-list">
              <div className="info-row">
                <Icon name="telephone" />
                <div className="grow"><small>Số điện thoại (đăng nhập)</small><a href={'tel:' + u.phone}>{u.phone}</a></div>
              </div>
              <div className="info-row">
                <Icon name="envelope" />
                <div className="grow"><small>Gmail</small>{u.email ? <a href={'mailto:' + u.email}>{u.email}</a> : <span className="muted">Chưa có</span>}</div>
              </div>
              <div className="info-row">
                <Icon name="cake2" />
                <div className="grow"><small>Ngày sinh</small>{u.birthday ? fmtBirthday(u.birthday) : <span className="muted">Chưa có</span>}</div>
              </div>
              <div className="info-row">
                <Icon name="geo-alt" />
                <div className="grow"><small>Địa chỉ</small>{u.address || <span className="muted">Chưa có</span>}</div>
              </div>
              <div className="info-row">
                <Icon name="shop" />
                <div className="grow"><small>Chi nhánh</small>{u.branch_name || 'Mọi chi nhánh'}</div>
              </div>
              <div className="info-row">
                <Icon name="chat-dots" />
                <div className="grow"><small>Zalo (hỏi trợ lý AI)</small>{u.zalo_linked ? 'Đã liên kết' : <span className="muted">Chưa liên kết</span>}</div>
              </div>
              <div className="info-row">
                <Icon name="calendar3" />
                <div className="grow"><small>Ngày tạo tài khoản</small>{fmtDate(u.created_at && u.created_at.replace(' ', 'T') + 'Z')}</div>
              </div>
            </div>
            <div className="profile-actions">
              <a className="btn ghost" href={'tel:' + u.phone}><Icon name="telephone" /> Gọi</a>
              {u.email && <a className="btn ghost" href={'mailto:' + u.email}><Icon name="envelope" /> Gửi mail</a>}
              {u.can_edit ? (
                <button className="btn primary" onClick={() => setEditing(true)}><Icon name="pencil" /> Sửa thông tin</button>
              ) : (
                <div className="muted small">Nhân viên chi nhánh khác – chỉ xem.</div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function ManageStaff() {
  const { user, setUser } = useAuth();
  const admin = isAdmin(user);
  const [users, setUsers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [edit, setEdit] = useState(null); // 'new' = đang thêm
  const [open, setOpen] = useState(null); // id đang xem hồ sơ
  const [bName, setBName] = useState('');
  const [search, setSearch] = useState('');
  const [fBranch, setFBranch] = useState('');
  const [fRole, setFRole] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [err, setErr] = useState('');

  const reload = () => {
    api('/users').then((d) => setUsers(d.users)).catch((e) => setErr(e.message));
    api('/branches').then((d) => setBranches(d.branches));
  };
  useEffect(reload, []);

  const list = useMemo(() => {
    const s = search.trim().toLowerCase();
    return users.filter(
      (u) =>
        (showInactive || u.active) &&
        (!fBranch || String(u.branch_id) === fBranch) &&
        (!fRole || u.roles.includes(fRole)) &&
        (!s || u.name.toLowerCase().includes(s) || u.phone.includes(s) || (u.email || '').includes(s)),
    );
  }, [users, search, fBranch, fRole, showInactive]);
  const openUser = users.find((u) => u.id === open);

  const addBranch = async (e) => {
    e.preventDefault();
    try {
      await api('/branches', { method: 'POST', body: { name: bName } });
      setBName('');
      reload();
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <>
      {admin && (
        <div className="card">
          <h3>Chi nhánh</h3>
          <div className="badges">
            {branches.map((b) => (
              <span key={b.id} className="badge gray">
                {b.name}
              </span>
            ))}
          </div>
          <form className="toolbar" onSubmit={addBranch}>
            <input placeholder="Tên chi nhánh mới" value={bName} onChange={(e) => setBName(e.target.value)} />
            <button className="btn small primary" disabled={!bName.trim()}>
              + Thêm
            </button>
          </form>
        </div>
      )}

      <div className="toolbar">
        <input placeholder="Tìm tên, SĐT hoặc Gmail" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={fBranch} onChange={(e) => setFBranch(e.target.value)}>
          <option value="">Mọi chi nhánh</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select value={fRole} onChange={(e) => setFRole(e.target.value)}>
          <option value="">Mọi vai trò</option>
          {Object.entries(ROLE_LABEL).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Hiện người đã nghỉ
        </label>
        <button className="btn primary" onClick={() => setEdit('new')}>
          + Thêm nhân viên
        </button>
      </div>
      <p className="muted small">
        {list.length} nhân viên · Bấm vào một người để xem hồ sơ · Mật khẩu mặc định là 4 số cuối SĐT
      </p>
      {err && <div className="error">{err}</div>}
      {edit === 'new' && (
        <div className="card">
          <UserForm
            initial={{ name: '', phone: '', roles: ['barista'], branch_id: user.branch_id || branches[0]?.id || null }}
            branches={branches}
            admin={admin}
            onCancel={() => setEdit(null)}
            onSave={async (body) => {
              await api('/users', { method: 'POST', body });
              setEdit(null);
              reload();
            }}
          />
        </div>
      )}

      <div className="staff-grid">
        {list.map((u) => (
          <button key={u.id} className={'card staff-card' + (u.active ? '' : ' dim')} onClick={() => setOpen(u.id)}>
            <Avatar user={u} size={48} />
            <div className="grow">
              <b>{u.name}</b> {!u.active && <span className="badge gray">Đã nghỉ</span>}
              <div className="sub">{u.phone} · {u.branch_name || 'Mọi chi nhánh'}</div>
              <RoleChips roles={u.roles} />
            </div>
            <Icon name="chevron-right" />
          </button>
        ))}
      </div>
      {openUser && (
        <Profile
          u={openUser}
          me={user}
          branches={branches}
          admin={admin}
          onClose={() => setOpen(null)}
          onSaved={(nu) => {
            setUsers((all) => all.map((x) => (x.id === nu.id ? nu : x)));
            if (nu.id === user.id) setUser({ ...user, name: nu.name, avatar: nu.avatar, email: nu.email });
          }}
        />
      )}
    </>
  );
}
