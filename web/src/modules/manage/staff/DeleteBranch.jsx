// Bảng xóa hẳn chi nhánh: cho thấy sẽ mất những gì, chọn xóa hay chuyển nhân viên, gõ tên để xác nhận
import { useEffect, useState } from 'react';
import { api } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import Sheet from '../../../core/Sheet.jsx';
import { Field, Picks, useSave } from '../../../core/Form.jsx';
import { t } from '../../../core/lang/index.js';

const ROWS = [
  ['staff', 'people', t('Nhân viên')],
  ['reports', 'camera', t('Báo cáo ảnh')],
  ['closings', 'cash-coin', t('Phiếu chốt ca')],
  ['sheets', 'journal-text', t('Sổ tồn')],
  ['exports', 'file-earmark-spreadsheet', t('File Excel tháng')],
];

export default function DeleteBranch({ branch, others, onClose, onDone }) {
  const [has, setHas] = useState(null);
  const [staff, setStaff] = useState(''); // '' | 'delete' | 'move'
  const [moveTo, setMoveTo] = useState(others[0]?.id);
  const [typed, setTyped] = useState('');
  const { busy, err, run } = useSave();
  useEffect(() => { run(async () => setHas(await api(`/branches/${branch.id}/contents`))); }, [branch.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = has && (!has.staff || staff) && typed.trim() === branch.name;
  const remove = (e) => {
    e.preventDefault();
    run(async () => {
      await api('/branches/' + branch.id, { method: 'DELETE', body: { confirm: typed, ...(staff === 'move' ? { move_to: moveTo } : { staff: 'delete' }) } });
      onDone();
    });
  };
  return (
    <Sheet title={t('Xóa chi nhánh')} onClose={onClose} dirty={false}>
      <form className="sheet-form" onSubmit={remove}>
        <div className="notice warn">{t`Xóa hẳn "${branch.name}" cùng mọi dữ liệu bên dưới. Không lấy lại được.`}</div>
        {has && (
          <div className="card rows">
            {ROWS.map(([k, icon, label]) => <div key={k}><Icon name={icon} /><span className="grow">{label}</span><b>{has[k]}</b></div>)}
          </div>
        )}
        {has?.staff > 0 && <Picks label={t`${has.staff} nhân viên của chi nhánh này`} options={[['delete', t('Xóa luôn tài khoản')], ['move', t('Chuyển chi nhánh khác')]]} value={staff} onPick={setStaff} />}
        {staff === 'move' && (
          <Field label={t('Chuyển nhân viên sang')}>
            <select value={moveTo} onChange={(e) => setMoveTo(Number(e.target.value))}>
              {others.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
        )}
        {has?.admins > 0 && staff !== 'move' && <p className="muted small">{t`${has.admins} tài khoản quản trị ở đây vẫn được giữ.`}</p>}
        <Field label={t`Gõ lại tên "${branch.name}" để xác nhận`}><input value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} /></Field>
        {err && <div className="error">{err}</div>}
        <button className="btn danger" disabled={busy || !ready}><Icon name="trash" /> {t('Xóa hẳn chi nhánh')}</button>
      </form>
    </Sheet>
  );
}
