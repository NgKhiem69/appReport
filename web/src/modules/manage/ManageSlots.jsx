// Trang Khung & ảnh mẫu: mỗi thẻ là 1 nhóm khung, bấm vào từng phần để mở bảng sửa
import { useEffect, useState } from 'react';
import { api } from '../../core/api.js';
import { useAuth, isAdmin } from '../../core/App.jsx';
import { Icon } from '../../core/Icon.jsx';
import GroupSheet from './slots/GroupSheet.jsx';
import GroupCard from './slots/GroupCard.jsx';
import SlotCard from './slots/SlotCard.jsx';
import { t } from '../../core/lang/index.js';
import './manage.css';

export default function ManageSlots() {
  const { user } = useAuth();
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState(user.branch_id || '');
  const [groups, setGroups] = useState(null);
  const [singles, setSingles] = useState([]);
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    api('/branches')
      .then((d) => {
        setBranches(d.branches);
        if (!branchId && d.branches[0]) setBranchId(d.branches[0].id);
      })
      .catch((e) => setErr(e.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const reload = () => {
    if (!branchId) return;
    Promise.all([api('/slot-groups?branch_id=' + branchId), api('/slots?branch_id=' + branchId)])
      .then(([g, s]) => {
        setGroups(g.groups);
        setSingles(s.slots);
        setErr('');
      })
      .catch((e) => setErr(e.message));
  };
  useEffect(reload, [branchId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="page-tools">
        {isAdmin(user) && branches.length > 1 && (
          <select value={branchId} aria-label={t('Chi nhánh')} onChange={(e) => setBranchId(Number(e.target.value))}>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
        <button className="btn primary" onClick={() => setAdding(true)} disabled={!branchId}><Icon name="plus-lg" /> {t('Thêm khung')}</button>
      </div>
      <p className="muted page-hint">{t('AI so ảnh nhân viên gửi với ảnh mẫu và đọc giờ in trên ảnh. Ảnh giống mẫu từ 40% và chụp đúng giờ là đạt.')}</p>
      {err && <div className="error">{err}</div>}
      {!groups ? (
        !err && <div className="muted">{t('Đang tải…')}</div>
      ) : (
        <div className="slot-grid">
          {!groups.length && !singles.length && (
            <div className="card muted">{t('Chưa có khung nào. Bấm Thêm khung để tạo, vd Pha chế, Phục vụ, Thu ngân.')}</div>
          )}
          {groups.map((g) => <GroupCard key={g.key} group={g} reload={reload} />)}
          {singles.map((s) => <SlotCard key={s.id} slot={s} reload={reload} />)}
        </div>
      )}
      {adding && (
        <GroupSheet
          onClose={() => setAdding(false)}
          onSave={async (v) => {
            await api('/slot-groups', { method: 'POST', body: { ...v, branch_id: branchId } });
            setAdding(false);
            reload();
          }}
        />
      )}
    </>
  );
}
