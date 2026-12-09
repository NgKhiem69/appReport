import { useEffect, useState } from 'react';
import { api, ROLE_LABEL } from '../../core/api.js';
import { useAuth, isAdmin } from '../../core/App.jsx';
import { Icon } from '../../core/Icon.jsx';
import SlotForm from './slots/SlotForm.jsx';
import DryItems from './slots/DryItems.jsx';
import SlotCard from './slots/SlotCard.jsx';

const EMPTY = { name: '', role: 'barista', start_time: '07:00', deadline_min: 15, late_min: 60, weekdays: '0123456', cash_close: 0 };

export default function ManageSlots() {
  const { user } = useAuth();
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState(user.branch_id || '');
  const [slots, setSlots] = useState(null);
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
    api('/slots?branch_id=' + branchId)
      .then((d) => setSlots(d.slots))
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
        <button className="btn primary" onClick={() => setAdding(true)} disabled={!branchId}>
          + Thêm khung báo cáo
        </button>
        {['barista', 'server', 'cashier'].map((role) => (
          <button
            key={role}
            className="btn ghost"
            disabled={!branchId}
            onClick={async () => {
              const label = ROLE_LABEL[role].toLowerCase();
              if (!confirm(`Tạo 8 khung đầu/cuối ca cho ${label} (ca 00h-06h, 06h-12h, 12h-18h, 18h-24h, gửi ảnh trước 15 phút)?${role === 'cashier' ? ' Khung cuối ca kèm form chốt ca thu ngân.' : ''} Khung trùng tên sẽ được bỏ qua.`)) return;
              try {
                const d = await api('/slots/generate', { method: 'POST', body: { role, branch_id: branchId } });
                alert(`Đã tạo ${d.created} khung mới.`);
                reload();
              } catch (e) {
                setErr(e.message);
              }
            }}
          >
            <Icon name="clock-history" /> Tạo khung 4 ca – {ROLE_LABEL[role]}
          </button>
        ))}
      </div>
      <p className="muted small">
        Bấm vào hạng mục để đổi ảnh mẫu hoặc tiêu chí: áp dụng cho cả 8 khung cùng vai trò (đầu + cuối ca của 4 ca). AI đạt khi ảnh nộp giống mẫu từ 40% và giờ in trên ảnh nằm trong khung 15 phút.
      </p>
      {err && <div className="error">{err}</div>}
      {adding && (
        <div className="card">
          <SlotForm
            initial={EMPTY}
            onCancel={() => setAdding(false)}
            onSave={async (v) => {
              await api('/slots', { method: 'POST', body: { ...v, branch_id: branchId } });
              setAdding(false);
              reload();
            }}
          />
        </div>
      )}
      {branchId && <DryItems branchId={branchId} />}
      {!slots ? (
        <div className="muted">Đang tải…</div>
      ) : (
        slots.map((s) => <SlotCard key={s.id} slot={s} reload={reload} />)
      )}
    </>
  );
}
