// Phiếu chốt của 1 ca: trạng thái, thông báo, form nhập và phần xử lý của quản lý
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, hhmm } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import ClosingForm from './ClosingForm.jsx';
import ConfirmBox from './ConfirmBox.jsx';
import { AskEdit, ReviewRequests } from '../stock/EditRequest.jsx';
import { MISMATCH, STATUS, mismatchLabel } from './shift.js';
import { shortShift } from '../../core/shifts.js';
import { t, ts } from '../../core/lang/index.js';

export default function ShiftClosing({ code, manager, onSession, onSent }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [managerEdit, setManagerEdit] = useState(false);
  const alive = useRef(true); // đã chuyển sang ca khác thì bỏ kết quả về trễ
  const load = useCallback(() => {
    api('/cash/' + code)
      .then((d) => {
        if (!alive.current) return;
        setData(d);
        onSession(d.session);
        setErr('');
      })
      .catch((e) => setErr(e.message));
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    alive.current = true;
    load();
    return () => { alive.current = false; };
  }, [load]);
  const refresh = () => {
    setManagerEdit(false);
    load();
    onSent?.();
  };

  if (err) return <div className="error">{err}</div>;
  if (!data) return <div className="muted">{t('Đang tải…')}</div>;
  const { session: s, closing: c, can_edit } = data;
  const draft = c.status === 'draft';
  const [label, color] = STATUS[c.status];
  const canEdit = can_edit && (!manager || draft || managerEdit);

  return (
    <>
      <div className="card book-head">
        <div className="grow">
          <h2>{t('Chốt ca')} {shortShift(s.slot_name)}</h2>
          <div className="badges">
            <span className={'badge ' + color}>{label}</span>
            {c.mismatch && !draft && <span className={'badge ' + MISMATCH[c.mismatch][1]}>{mismatchLabel(c.mismatch, c.edit_count)}</span>}
          </div>
          <div className="muted small">
            {c.submitted_at
              ? t`${c.submitter_name} gửi lúc ${hhmm(c.submitted_at)}${c.edit_count ? t`, đã sửa ${c.edit_count} lần` : ''}`
              : t`Mở ${hhmm(s.opens_at)}, hạn ${hhmm(s.deadline_at)}, nhận trễ đến ${hhmm(s.closes_at)}`}
          </div>
        </div>
      </div>
      {c.status === 'confirmed' && <div className="notice good"><Icon name="patch-check-fill" /> {c.confirmer_name} {t('xác nhận lúc')} {hhmm(c.confirmed_at)}{c.confirm_note && `: ${c.confirm_note}`}</div>}
      {draft && c.confirm_note && (
        <div className="notice warn">
          <Icon name="pencil-square" /> {c.fix_requester_name || t('Quản lý')} {c.confirm_note.startsWith('đã duyệt') ? ts(c.confirm_note) : t`yêu cầu sửa: ${c.confirm_note}`}.{c.fix_deadline && t` Hạn ${hhmm(c.fix_deadline)}.`} {t('Sửa xong nhớ gửi lại.')}
        </div>
      )}
      {draft && !can_edit && s.state === 'chua_mo' && <div className="notice"><Icon name="clock" /> {t('Ca này chưa mở, quay lại lúc')} {hhmm(s.opens_at)}.</div>}
      {draft && !can_edit && s.state === 'het_gio' && <div className="notice warn"><Icon name="lock" /> {t('Đã hết giờ gửi phiếu chốt ca này.')}</div>}

      <ClosingForm code={code} closing={c} canEdit={canEdit} isManager={manager} onChange={refresh}>
        {manager && can_edit && !draft && (
          <button className="btn ghost book-first" onClick={() => setManagerEdit((x) => !x)}><Icon name={managerEdit ? 'eye' : 'pencil'} /> {managerEdit ? t('Thôi sửa, chỉ xem') : t('Sửa số trong phiếu')}</button>
        )}
        {manager && data.edit_requests?.length > 0 && <div className="book-first"><ReviewRequests requests={data.edit_requests} onDone={load} base="/cash/edit-requests/" title={t('Đơn xin sửa chốt ca')} /></div>}
        {data.can_ask_edit && (
          <AskEdit code={code} request={data.my_request} onDone={load} url={`/cash/${code}/edit-request`} label={t('Xin sửa chốt ca')} placeholder={t('Lý do. Vd: đếm nhầm bánh quy, đúng là 12 gói')} />
        )}
        {manager && <ConfirmBox code={code} closing={c} canConfirm={data.can_confirm} canReopen={data.can_reopen} onChange={refresh} />}
      </ClosingForm>
    </>
  );
}
