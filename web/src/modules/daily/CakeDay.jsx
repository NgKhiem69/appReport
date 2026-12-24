// Sổ bánh 1 ngày cho quản lý: bảng lấy ra, còn lại, đã hết, ai ghi lúc nào. Bấm 1 dòng để sửa số
import { useState } from 'react';
import { api, dateVN, hhmm, todayVN } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { useSave } from '../../core/Form.jsx';
import { useLoad, FormSheet, Loading, Empty, vnd } from '../../core/book.jsx';
import { DayNav, ItemPhoto, Stepper, useCounts, whoWhen } from './parts.jsx';
import { t } from '../../core/lang/index.js';

const STEPS = [['am', t('Sáng lấy ra')], ['pm', t('Tối lấy thêm')], ['left', t('Còn lại')]];
const taken = (i) => (i.am?.qty || 0) + (i.pm?.qty || 0);
const gone = (i) => (i.left ? taken(i) - i.left.qty : null);

export default function CakeDay({ branchId }) {
  const [date, setDate] = useState(todayVN());
  const [editId, setEditId] = useState(null);
  const { data, err, reload } = useLoad(`/daily/cakes?branch_id=${branchId}&date=${date}`);
  const { busy, err: closeErr, run } = useSave();
  const toggleClose = async () => {
    const closing = !data.closed;
    if (!confirm(closing ? t`Chốt sổ bánh ngày ${dateVN(date)}?` : t`Mở lại sổ ngày ${dateVN(date)}? Nếu là hôm nay thì nhân viên lại sửa được.`)) return;
    await run(() => (closing
      ? api('/daily/cakes/close', { method: 'POST', body: { branch_id: branchId, date, rows: [] } })
      : api(`/daily/cakes/close?branch_id=${branchId}&date=${date}`, { method: 'DELETE' })));
    reload();
  };
  const used = data?.items.filter((i) => i.am || i.pm || i.left) || [];
  const sum = (f) => used.reduce((s, i) => s + (f(i) || 0), 0);
  const item = data?.items.find((i) => i.id === editId);

  return (
    <>
      <DayNav date={date} onChange={setDate} />
      {!data ? <Loading err={err} /> : !data.items.length ? (
        <Empty icon="basket">{t('Chưa có loại bánh nào. Sang mục Danh sách để thêm, nhân viên sẽ ghi số lấy ra và còn lại mỗi ngày.')}</Empty>
      ) : (
        <>
          <div className="figures cake-figures">
            <div className="card"><small>{t('Lấy ra')}</small><b>{sum(taken)}</b></div>
            <div className="card"><small>{t('Còn lại')}</small><b>{sum((i) => i.left?.qty)}</b></div>
            <div className="card"><small>{t('Đã hết')}</small><b>{sum(gone)}</b></div>
          </div>
          <div className={'notice cake-status' + (data.closed ? ' good' : '')}>
            <span className="grow"><Icon name={data.closed ? 'lock' : 'unlock'} /> {data.closed ? t`Đã chốt lúc ${hhmm(data.closed.at)}, ${data.closed.name}` : used.length ? t('Chưa chốt sổ') : t('Chưa ghi số nào')}</span>
            {(data.closed || used.length > 0) && <button className="btn small on-page" disabled={busy} onClick={toggleClose}>{data.closed ? t('Mở lại') : t('Chốt sổ')}</button>}
          </div>
          {closeErr && <div className="error">{closeErr}</div>}
          <div className="card cake-table">
            <table>
              <thead>
                <tr><th>{t('Bánh')}</th><th>{t('Tồn hôm qua')}</th>{STEPS.map(([k, label]) => <th key={k}>{label}</th>)}<th>{t('Đã hết')}</th></tr>
              </thead>
              <tbody>
                {data.items.map((i) => (
                  <tr key={i.id} onClick={() => setEditId(i.id)}>
                    <th scope="row">
                      <button type="button" aria-label={t`Sửa số của ${i.name}`}><ItemPhoto item={i} icon="basket" /><span><b>{i.name}</b><small>{vnd(i.price)}</small></span></button>
                    </th>
                    <td data-label={t('Tồn hôm qua')}>{i.before ?? '–'}</td>
                    {STEPS.map(([k, label]) => <td key={k} data-label={label}>{i[k]?.qty ?? '–'}<small>{whoWhen(i[k])}</small></td>)}
                    <td data-label={t('Đã hết')}><b>{gone(i) ?? '–'}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {item && <EditSheet item={item} branchId={branchId} data={data} reload={reload} onClose={() => setEditId(null)} />}
    </>
  );
}

function EditSheet({ item, branchId, data, reload, onClose }) {
  const counts = useCounts({ path: '/daily/cakes', branchId, data, reload });
  const save = () =>
    api('/daily/cakes', { method: 'PUT', body: { branch_id: branchId, date: data.date, rows: counts.rows } }).catch((e) => {
      reload(); // nhân viên vừa ghi cùng ô: hiện số mới của họ rồi mới cho lưu lại
      throw e;
    });
  return (
    <FormSheet
      title={item.name} dirty={counts.rows.length > 0} disabled={!counts.rows.length} onClose={onClose} onDone={() => { reload(); onClose(); }}
      onSave={save}
    >
      {STEPS.map(([k, label]) => (
        <div key={k} className="edit-count">
          <span><b>{label}</b><small>{whoWhen(item[k]) || t('Chưa ghi')}</small></span>
          <Stepper label={label} value={counts.value(item, k)} onChange={(v) => counts.set(item, k, v)} />
        </div>
      ))}
    </FormSheet>
  );
}
