// Trang Khung & ảnh mẫu: danh sách nhóm khung báo cáo theo chi nhánh
import { useEffect, useState } from 'react';
import { api } from '../../core/api.js';
import { useAuth, isAdmin } from '../../core/App.jsx';
import GroupForm from './slots/GroupForm.jsx';
import GroupCard from './slots/GroupCard.jsx';
import SlotCard from './slots/SlotCard.jsx';

const EMPTY = { name: '', role: 'barista', moments: ['dau', 'cuoi'] };

export default function ManageSlots() {
  const { user } = useAuth();
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState(user.branch_id || '');
  const [groups, setGroups] = useState(null);
  const [singles, setSingles] = useState([]);
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    api('/branches').then((d) => {
      setBranches(d.branches);
      if (!branchId && d.branches[0]) setBranchId(d.branches[0].id);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const reload = () => {
    if (!branchId) return;
    Promise.all([api('/slot-groups?branch_id=' + branchId), api('/slots?branch_id=' + branchId)])
      .then(([g, s]) => {
        setGroups(g.groups);
        setSingles(s.slots);
      })
      .catch((e) => setErr(e.message));
  };
  useEffect(reload, [branchId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="toolbar">
        {isAdmin(user) && (
          <select value={branchId} onChange={(e) => setBranchId(Number(e.target.value))}>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
        <button className="btn primary" onClick={() => setAdding(true)} disabled={!branchId || adding}>
          + Thêm khung
        </button>
      </div>
      <p className="muted small">
        Khung ảnh báo cáo vệ sinh của pha chế, phục vụ, thu ngân. Nhập tên khung (vd Pha chế), chọn đầu / giữa / cuối ca → hệ thống tự tạo khung
        cho 4 ca (00h–06h, 06h–12h, 12h–18h, 18h–24h). Mỗi khung nhận ảnh 15 phút: vd ca 18h–24h đầu ca 18h00–18h15, giữa ca 21h00–21h15, cuối ca
        23h45–24h00. Hạng mục + ảnh mẫu nhập 1 lần dùng chung. AI đạt khi ảnh giống mẫu từ 40% và giờ in trên ảnh nằm trong giờ nhận.
      </p>
      {err && <div className="error">{err}</div>}
      {adding && (
        <div className="card">
          <GroupForm
            isNew
            initial={EMPTY}
            onCancel={() => setAdding(false)}
            onSave={async (v) => {
              await api('/slot-groups', { method: 'POST', body: { ...v, branch_id: branchId } });
              setAdding(false);
              reload();
            }}
          />
        </div>
      )}
      {!groups ? (
        <div className="muted">Đang tải…</div>
      ) : (
        <>
          {!groups.length && !singles.length && !adding && (
            <div className="card muted">Chưa có khung nào. Bấm “+ Thêm khung” để tạo, vd Pha chế, Phục vụ, Thu ngân.</div>
          )}
          {groups.map((g) => (
            <GroupCard key={g.key} group={g} reload={reload} />
          ))}
          {singles.map((s) => (
            <SlotCard key={s.id} slot={s} reload={reload} />
          ))}
        </>
      )}
    </>
  );
}
