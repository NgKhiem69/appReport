// Nhân viên xin sửa sổ đã khóa / quản lý duyệt hoặc từ chối (dùng chung cho sổ tồn và chốt ca)
import { useState } from 'react';
import { api, dateVN, hhmm } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { t } from '../../core/lang/index.js';

const when = (iso) => `${hhmm(iso)} ${dateVN(iso.slice(0, 10)).slice(0, 5)}`;

/** Nhân viên: sổ đã khóa → ghi lý do xin sửa gửi quản lý; xem trạng thái đơn */
export function AskEdit({ code, request, onDone, url, label = t('Xin sửa sổ'), placeholder = t('Lý do: vd đếm nhầm ly 500ml, đúng là 180') }) {
  const [reason, setReason] = useState('');
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState('');
  const send = async () => {
    setErr('');
    try {
      await api(url || `/stock/sheets/${code}/edit-request`, { method: 'POST', body: { reason } });
      setOpen(false);
      onDone();
    } catch (e) {
      setErr(e.message);
    }
  };
  if (request?.status === 'pending') {
    return <div className="notice"><Icon name="hourglass-split" /> {t('Đã gửi đơn xin sửa lúc')} {when(request.created_at)} {t('– đang chờ quản lý duyệt.')}</div>;
  }
  return (
    <div className="card confirm-box">
      {request?.status === 'rejected' && (
        <div className="muted small"><Icon name="x-circle" /> {t('Đơn trước bị từ chối')}{request.decide_note ? `: ${request.decide_note}` : ''}.</div>
      )}
      {request?.status === 'approved' && (
        <div className="muted small"><Icon name="clock" /> {t('Hạn sửa được duyệt đã hết lúc')} {when(request.until)}.</div>
      )}
      {!open ? (
        <button className="btn ghost" onClick={() => setOpen(true)}><Icon name="pencil-square" /> {label}</button>
      ) : (
        <>
          <b>{t('Xin quản lý cho sửa')}</b>
          <textarea rows={2} autoFocus placeholder={placeholder} value={reason} onChange={(e) => setReason(e.target.value)} />
          {err && <div className="error">{err}</div>}
          <div className="seg">
            <button className="btn primary" disabled={!reason.trim()} onClick={send}><Icon name="send" /> {t('Gửi quản lý')}</button>
            <button className="btn ghost" onClick={() => setOpen(false)}>{t('Hủy')}</button>
          </div>
        </>
      )}
    </div>
  );
}

/** Quản lý: đơn xin sửa đang chờ → duyệt (cho sửa trong N giờ) hoặc từ chối */
export function ReviewRequests({ requests, onDone, base = '/stock/edit-requests/', title = t('Đơn xin sửa sổ') }) {
  const [hours, setHours] = useState(2);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  if (!requests?.length) return null;
  const decide = async (id, action) => {
    setErr('');
    try {
      await api(base + id, { method: 'POST', body: { action, hours, note } });
      setNote('');
      onDone();
    } catch (e) {
      setErr(e.message);
    }
  };
  return (
    <div className="card confirm-box req-box">
      <b><Icon name="pencil-square" /> {title} ({requests.length})</b>
      {requests.map((r) => (
        <div key={r.id} className="req">
          <div><b>{r.user_name}</b> <span className="muted small">· {when(r.created_at)}</span></div>
          <div>{r.reason}</div>
          <div className="seg">
            <button className="btn primary small" onClick={() => decide(r.id, 'approve')}><Icon name="check2" /> {t('Duyệt')}</button>
            <select value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label={t('Cho sửa trong')}>
              {[1, 2, 4, 8, 24].map((h) => <option key={h} value={h}>{t`sửa trong ${h} giờ`}</option>)}
            </select>
            <button className="btn ghost small" onClick={() => decide(r.id, 'reject')}><Icon name="x" /> {t('Từ chối')}</button>
          </div>
        </div>
      ))}
      <input placeholder={t('Ghi chú cho nhân viên (không bắt buộc)')} value={note} onChange={(e) => setNote(e.target.value)} />
      {err && <div className="error">{err}</div>}
    </div>
  );
}
