import { useEffect, useMemo, useState } from 'react';
import { api, ROLE_LABEL } from '../../core/api.js';
import { useAuth, isAdmin } from '../../core/App.jsx';

const last4 = (phone) => String(phone || '').replace(/\D/g, '').slice(-4);
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—');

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
        <label>Vai trò</label>
        <div className="days">
          {roleList.map((r) => (
            <button type="button" key={r} className={'chip' + (v.roles.includes(r) ? ' on' : '')} onClick={() => toggle(r)}>
              {ROLE_LABEL[r]}
            </button>
          ))}
        </div>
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

function Stats({ s }) {
  if (!s.total) return <span className="muted small">Chưa nộp báo cáo trong 30 ngày</span>;
  return (
    <span className="badges">
      <span className="badge gray">{s.total} báo cáo</span>
      <span className="badge green">{s.approved} đạt</span>
      {s.rejected > 0 && <span className="badge red">{s.rejected} không đạt</span>}
      {s.pending > 0 && <span className="badge yellow">{s.pending} chờ duyệt</span>}
      {s.late > 0 && <span className="badge orange">{s.late} trễ</span>}
    </span>
  );
}

export default function ManageStaff() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const [users, setUsers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [edit, setEdit] = useState(null); // user | 'new'
  const [open, setOpen] = useState(null); // id đang xem chi tiết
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
        (!s || u.name.toLowerCase().includes(s) || u.phone.includes(s)),
    );
  }, [users, search, fBranch, fRole, showInactive]);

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
        <input placeholder="Tìm tên hoặc SĐT" value={search} onChange={(e) => setSearch(e.target.value)} />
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
        {list.length} nhân viên · Thống kê báo cáo tính trong 30 ngày gần nhất · Mật khẩu mặc định là 4 số cuối SĐT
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

      <div className="list">
        {list.map((u) =>
          edit?.id === u.id ? (
            <div key={u.id} className="card">
              <UserForm
                initial={u}
                branches={branches}
                admin={admin}
                onCancel={() => setEdit(null)}
                onSave={async (body) => {
                  await api('/users/' + u.id, { method: 'PUT', body });
                  setEdit(null);
                  reload();
                }}
              />
            </div>
          ) : (
            <div key={u.id} className={'card' + (u.active ? '' : ' dim')}>
              <div className="row-card" onClick={() => setOpen(open === u.id ? null : u.id)}>
                <span className="avatar">{u.name.trim().split(' ').pop()[0]}</span>
                <div className="grow">
                  <b>{u.name}</b> {!u.active && <span className="badge gray">Đã nghỉ</span>}
                  <div className="muted small">
                    {u.phone} · {u.roles.map((r) => ROLE_LABEL[r]).join(', ')} · {u.branch_name || 'Mọi chi nhánh'}
                  </div>
                  <Stats s={u.stats} />
                </div>
                <span className="muted small">{open === u.id ? '▲' : '▼'}</span>
              </div>
              {open === u.id && (
                <div className="detail">
                  <table className="kv">
                    <tbody>
                      <tr><td>Họ tên</td><td>{u.name}</td></tr>
                      <tr><td>Số điện thoại</td><td><a href={'tel:' + u.phone}>{u.phone}</a></td></tr>
                      <tr><td>Vai trò</td><td>{u.roles.map((r) => ROLE_LABEL[r]).join(', ')}</td></tr>
                      <tr><td>Chi nhánh</td><td>{u.branch_name || 'Mọi chi nhánh'}</td></tr>
                      <tr><td>Trạng thái</td><td>{u.active ? 'Đang làm việc' : 'Đã nghỉ'}</td></tr>
                      <tr><td>Ngày tạo tài khoản</td><td>{fmtDate(u.created_at && u.created_at.replace(' ', 'T') + 'Z')}</td></tr>
                      <tr><td>Báo cáo 30 ngày</td><td>{u.stats.total} (đạt {u.stats.approved}, không đạt {u.stats.rejected}, trễ {u.stats.late})</td></tr>
                      <tr><td>Nộp gần nhất</td><td>{fmtDate(u.stats.last_at)}</td></tr>
                    </tbody>
                  </table>
                  {u.can_edit ? (
                    <button className="btn small ghost" onClick={() => setEdit(u)}>
                      Sửa thông tin
                    </button>
                  ) : (
                    <div className="muted small">Nhân viên chi nhánh khác – chỉ xem.</div>
                  )}
                </div>
              )}
            </div>
          ),
        )}
      </div>
    </>
  );
}
