// Quản trị chi nhánh: thêm, sửa, xóa (chuyển nhân viên sang chi nhánh khác)
import { useState } from 'react';
import { api } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';

/** Quản trị: thêm / sửa / xóa chi nhánh (phạm vi làm việc của nhân viên) */
export default function Branches({ branches, users, reload }) {
  const [adding, setAdding] = useState({ name: '', address: '' });
  const [edit, setEdit] = useState(null); // { id, name, address }
  const [del, setDel] = useState(null); // { id, move_to }
  const [err, setErr] = useState('');
  const staffOf = (id) => users.filter((u) => u.branch_id === id).length;

  const run = async (fn) => {
    setErr('');
    try {
      await fn();
      reload();
    } catch (e) {
      setErr(e.message);
    }
  };
  const add = (e) => {
    e.preventDefault();
    run(async () => {
      await api('/branches', { method: 'POST', body: adding });
      setAdding({ name: '', address: '' });
    });
  };

  return (
    <div className="card branches">
      <h3><Icon name="shop" /> Chi nhánh (phạm vi)</h3>
      <div className="branch-list">
        {branches.map((b) => {
          const staff = staffOf(b.id);
          if (edit?.id === b.id) {
            return (
              <form
                key={b.id}
                className="branch-row editing"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    await api('/branches/' + b.id, { method: 'PUT', body: { name: edit.name, address: edit.address } });
                    setEdit(null);
                  });
                }}
              >
                <input value={edit.name} maxLength={60} placeholder="Tên chi nhánh" onChange={(e) => setEdit({ ...edit, name: e.target.value })} autoFocus />
                <input value={edit.address} maxLength={200} placeholder="Địa chỉ (không bắt buộc)" onChange={(e) => setEdit({ ...edit, address: e.target.value })} />
                <div className="seg">
                  <button className="btn small primary" disabled={!edit.name.trim()}>Lưu</button>
                  <button type="button" className="btn small ghost" onClick={() => setEdit(null)}>Hủy</button>
                </div>
              </form>
            );
          }
          return (
            <div key={b.id} className="branch-row">
              <div className="grow">
                <b>{b.name}</b>
                <div className="muted small">
                  {staff} nhân viên{b.address ? ' · ' + b.address : ''}
                </div>
              </div>
              <button className="icon-btn" title="Sửa" onClick={() => { setDel(null); setEdit({ id: b.id, name: b.name, address: b.address || '' }); }}>
                <Icon name="pencil" />
              </button>
              <button
                className="icon-btn danger"
                title="Xóa"
                disabled={branches.length <= 1}
                onClick={() => {
                  setEdit(null);
                  if (staff) setDel({ id: b.id, move_to: branches.find((x) => x.id !== b.id)?.id });
                  else if (confirm(`Xóa chi nhánh "${b.name}"? Khung báo cáo, sổ đồ khô và dữ liệu chưa dùng của chi nhánh này sẽ bị xóa theo.`)) {
                    run(() => api('/branches/' + b.id, { method: 'DELETE' }));
                  }
                }}
              >
                <Icon name="trash" />
              </button>
              {del?.id === b.id && (
                <div className="branch-move">
                  <span className="small">Chuyển {staff} nhân viên sang</span>
                  <select value={del.move_to || ''} onChange={(e) => setDel({ ...del, move_to: Number(e.target.value) })}>
                    {branches.filter((x) => x.id !== b.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </select>
                  <button
                    className="btn small danger"
                    onClick={() =>
                      confirm(`Chuyển nhân viên rồi xóa chi nhánh "${b.name}"?`) &&
                      run(async () => {
                        await api('/branches/' + b.id, { method: 'DELETE', body: { move_to: del.move_to } });
                        setDel(null);
                      })
                    }
                  >
                    <Icon name="trash" /> Chuyển & xóa
                  </button>
                  <button className="btn small ghost" onClick={() => setDel(null)}>Hủy</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <form className="branch-add" onSubmit={add}>
        <input placeholder="Tên chi nhánh mới" maxLength={60} value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} />
        <input placeholder="Địa chỉ (không bắt buộc)" maxLength={200} value={adding.address} onChange={(e) => setAdding({ ...adding, address: e.target.value })} />
        <button className="btn small primary" disabled={!adding.name.trim()}><Icon name="plus-lg" /> Thêm</button>
      </form>
      {err && <div className="error small">{err}</div>}
      <div className="muted small">Chi nhánh đã có báo cáo hoặc sổ sẽ không xóa được (để giữ lịch sử) – có thể đổi tên.</div>
    </div>
  );
}
