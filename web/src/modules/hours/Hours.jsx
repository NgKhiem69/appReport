// Trang Chấm công: ghi giờ từng ngày, xem tổng theo tháng. Quản trị thấy thêm tiền lương và trả lương
import { useEffect, useState } from 'react';
import { api, dateVN, todayVN, ROLE_LABEL } from '../../core/api.js';
import { useAuth, isAdmin } from '../../core/App.jsx';
import { useBranch } from '../../core/branch.js';
import BranchPicker from '../../core/BranchPicker.jsx';
import DateInput from '../../core/DateInput.jsx';
import { Icon } from '../../core/Icon.jsx';
import { useSave } from '../../core/Form.jsx';
import { toMin } from '../../core/shifts.js';
import { useLoad, useTab, addDays, num, QtyInput, Loading, Empty } from '../../core/book.jsx';
import Month from './Month.jsx';
import { t } from '../../core/lang/index.js';

export default function Hours() {
  const { user } = useAuth();
  const branch = useBranch({ one: true });
  const [tab, bar] = useTab([['ngay', t('Theo ngày')], ['thang', isAdmin(user) ? t('Bảng lương') : t('Theo tháng')]]);
  if (!branch.id) return <Loading />;
  return (
    <>
      <div className="branch-row"><BranchPicker branch={branch} /></div>
      {bar}
      {tab === 'ngay' ? <Day key={branch.id} branchId={branch.id} /> : <Month key={branch.id} branchId={branch.id} admin={isAdmin(user)} />}
    </>
  );
}

/** Độ dài các ca của chi nhánh, bỏ trùng: 4 ca 6 giờ chỉ cần 1 nút "1 ca (6 giờ)" */
const lengths = (shifts) => [...new Set(shifts.map((s) => ((toMin(s.end) - toMin(s.start) + 1440) % 1440 || 1440) / 60))].sort((a, b) => a - b);

function Day({ branchId }) {
  const [date, setDate] = useState(todayVN());
  const { data, err, reload } = useLoad(`/hours/day?branch_id=${branchId}&date=${date}`);
  const [edits, setEdits] = useState({}); // { user_id: { hours, ot } } các ô vừa sửa
  const [note, setNote] = useState('');
  const { busy, err: saveErr, run } = useSave();
  const dirty = Object.keys(edits).length > 0;
  useEffect(() => setEdits({}), [data]);

  const go = (d) => {
    if (!d || d > todayVN() || (dirty && !confirm(t('Bỏ các thay đổi chưa lưu?')))) return;
    setNote('');
    setDate(d);
  };
  const valueOf = (r) => ({ hours: r.hours || '', ot: r.ot || '', ...edits[r.user_id] });
  const set = (r, change) => {
    setNote('');
    setEdits({ ...edits, [r.user_id]: { ...valueOf(r), ...change } });
  };
  const save = async () => {
    const rows = Object.entries(edits).map(([id, x]) => ({ user_id: Number(id), hours: x.hours || 0, ot: x.ot || 0 }));
    if (await run(() => api('/hours/day', { method: 'PUT', body: { branch_id: branchId, date, rows } }))) {
      setNote(t`Đã lưu chấm công ngày ${dateVN(date)}.`);
      reload();
    }
  };
  const total = (data?.rows || []).reduce((s, r) => { const v = valueOf(r); return s + Number(v.hours || 0) + Number(v.ot || 0); }, 0);

  return (
    <>
      <div className="book-top day-nav">
        <button className="round-btn" aria-label={t('Ngày trước')} onClick={() => go(addDays(date, -1))}><Icon name="chevron-left" /></button>
        <DateInput value={date} max={todayVN()} onChange={(e) => go(e.target.value)} />
        <button className="round-btn" aria-label={t('Ngày sau')} disabled={date >= todayVN()} onClick={() => go(addDays(date, 1))}><Icon name="chevron-right" /></button>
      </div>
      {note && <div className="ok">{note}</div>}
      {!data ? <Loading err={err} /> : !data.rows.length ? (
        <Empty icon="people">{t('Chi nhánh chưa có nhân viên nào.')}</Empty>
      ) : (
        <>
          <p className="page-hint muted">{t('Bấm nút ca để cộng giờ, hoặc gõ số giờ. Giờ tăng ca tính 150%.')}</p>
          <div className="card hour-list">
            {data.rows.map((r) => {
              const v = valueOf(r);
              return (
                <div key={r.user_id} className="hour-row">
                  <span><b>{r.name}</b><small>{r.roles.map((x) => ROLE_LABEL[x]).join(', ')}</small></span>
                  <span className="hour-quick">
                    {lengths(data.shifts).map((h) => <button key={h} type="button" className="chip" aria-label={t`${r.name}: cộng 1 ca ${num(h)} giờ`} onClick={() => set(r, { hours: Math.min(24, Number(v.hours || 0) + h) })}>{t`+1 ca ${num(h)} giờ`}</button>)}
                    {(v.hours || v.ot) && <button type="button" className="chip" aria-label={t`${r.name}: nghỉ`} onClick={() => set(r, { hours: '', ot: '' })}>{t('Nghỉ')}</button>}
                  </span>
                  <label>{t('Giờ làm')}<QtyInput max="24" aria-label={t`Giờ làm của ${r.name}`} value={v.hours} onChange={(hours) => set(r, { hours })} /></label>
                  <label>{t('Tăng ca')}<QtyInput max="24" aria-label={t`Giờ tăng ca của ${r.name}`} value={v.ot} onChange={(ot) => set(r, { ot })} /></label>
                </div>
              );
            })}
          </div>
          {saveErr && <div className="error">{saveErr}</div>}
          <div className="card sticky-actions">
            <span>{t`Tổng ${num(total)} giờ`}</span>
            <button className="btn primary" disabled={busy || !dirty} onClick={save}>{busy ? t('Đang lưu…') : t('Lưu chấm công')}</button>
          </div>
        </>
      )}
    </>
  );
}
