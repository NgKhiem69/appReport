// Quản trị: danh sách chi nhánh. Bấm bút để đổi tên, địa chỉ hoặc xóa (nhân viên được chuyển sang chi nhánh khác)
import { useState } from 'react';
import { api } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import Sheet from '../../../core/Sheet.jsx';
import { Field, useSave } from '../../../core/Form.jsx';
import { t } from '../../../core/lang/index.js';

export default function Branches({ branches, users, reload }) {
  const [open, setOpen] = useState(null); // null | 'new' | chi nhánh đang sửa
  const staffOf = (id) => users.filter((u) => u.branch_id === id).length;
  const done = () => {
    setOpen(null);
    reload();
  };
  return (
    <section className="narrow">
      <h2 className="section">{t('Chi nhánh')}</h2>
      <div className="card rows">
        {branches.map((b) => (
          <div key={b.id}>
            <span className="grow"><b>{b.name}</b><small>{t`${staffOf(b.id)} nhân viên`}{b.address && `, ${b.address}`}</small></span>
            <button className="icon-btn soft" aria-label={t('Sửa chi nhánh ') + b.name} onClick={() => setOpen(b)}><Icon name="pencil" /></button>
          </div>
        ))}
      </div>
      <button className="btn on-page" onClick={() => setOpen('new')}><Icon name="plus-lg" /> {t('Thêm chi nhánh')}</button>
      {open && <BranchSheet branch={open === 'new' ? null : open} others={branches.filter((b) => b.id !== open.id)} staff={staffOf(open.id)} onClose={() => setOpen(null)} onDone={done} />}
    </section>
  );
}

function BranchSheet({ branch, others, staff, onClose, onDone }) {
  const [name, setName] = useState(branch?.name || '');
  const [address, setAddress] = useState(branch?.address || '');
  const [moveTo, setMoveTo] = useState(others[0]?.id);
  const { busy, err, run } = useSave();
  const save = async () => {
    await api('/branches' + (branch ? '/' + branch.id : ''), { method: branch ? 'PUT' : 'POST', body: { name, address } });
    onDone();
  };
  const remove = () => {
    const to = others.find((b) => b.id === moveTo)?.name;
    const what = staff ? t`Chuyển ${staff} nhân viên sang "${to}" rồi xóa chi nhánh "${branch.name}"?` : t`Xóa chi nhánh "${branch.name}"?`;
    if (!confirm(what + t(' Khung báo cáo, danh mục món và dữ liệu chưa dùng của chi nhánh này sẽ bị xóa theo.'))) return;
    run(async () => {
      await api('/branches/' + branch.id, { method: 'DELETE', body: staff ? { move_to: moveTo } : {} });
      onDone();
    });
  };
  return (
    <Sheet title={branch ? t('Sửa chi nhánh') : t('Thêm chi nhánh')} onClose={onClose} dirty={name !== (branch?.name || '') || address !== (branch?.address || '')}>
      <form className="sheet-form" onSubmit={(e) => { e.preventDefault(); run(save); }}>
        <Field label={t('Tên chi nhánh')}><input value={name} maxLength={60} autoFocus={!branch} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t('Địa chỉ (không bắt buộc)')}><input value={address} maxLength={200} onChange={(e) => setAddress(e.target.value)} /></Field>
        {err && <div className="error">{err}</div>}
        <button className="btn primary" disabled={busy || !name.trim()}>{busy ? t('Đang lưu…') : t('Lưu')}</button>
      </form>
      {branch && others.length > 0 && (
        <div className="sheet-form sheet-danger">
          {staff > 0 && (
            <Field label={t`Nếu xóa, chuyển ${staff} nhân viên sang`}>
              <select value={moveTo} onChange={(e) => setMoveTo(Number(e.target.value))}>
                {others.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
          )}
          <button type="button" className="btn danger" disabled={busy} onClick={remove}><Icon name="trash" /> {t('Xóa chi nhánh')}</button>
          <p className="muted small">{t('Chi nhánh đã có báo cáo hoặc sổ thì không xóa được, chỉ đổi tên.')}</p>
        </div>
      )}
    </Sheet>
  );
}
