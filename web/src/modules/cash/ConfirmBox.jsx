// Quản lý đối chiếu phiếu chốt ca: xác nhận, hoặc yêu cầu thu ngân sửa
import { useState } from 'react';
import { api } from '../../core/api.js';
import { ERR, Icon, Msg } from '../../core/Icon.jsx';
import { isOff } from './shift.js';
import { t } from '../../core/lang/index.js';

export default function ConfirmBox({ code, closing, onChange, canConfirm, canReopen }) {
  const [match, setMatch] = useState(closing.items.some((it) => (it.sold ?? 0) < 0) ? null : true); // đồ khô khớp hay không
  const [note, setNote] = useState('');
  const [hours, setHours] = useState(6);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  if (!canConfirm && !canReopen) return null;
  const off = isOff(closing);

  const send = async (body, ok) => {
    setBusy(true);
    setMsg('');
    try {
      const d = await api(`/cash/${code}/confirm`, { method: 'POST', body: { ...body, note } });
      setMsg(ok);
      setNote('');
      onChange(d.closing);
    } catch (e) {
      setMsg(ERR + e.message);
    } finally {
      setBusy(false);
    }
  };
  const reopen = () => {
    if (!note.trim()) return setMsg(ERR + t('Ghi vào ô ghi chú: thu ngân cần sửa gì'));
    if (confirm(t`Yêu cầu thu ngân sửa trong ${hours} giờ?`)) send({ action: 'reopen', hours }, t('Đã gửi yêu cầu sửa cho thu ngân.'));
  };

  return (
    <div className="card confirm-box">
      <b>{t('Quản lý đối chiếu')}</b>
      {canConfirm && (
        <div className="switch judge">
          <button type="button" className="bad" aria-pressed={match === false} onClick={() => setMatch(false)}>{t('Đồ khô lệch')}</button>
          <button type="button" aria-pressed={match === true} onClick={() => setMatch(true)}>{t('Đồ khô khớp')}</button>
        </div>
      )}
      <textarea rows={2} aria-label={t('Ghi chú đối chiếu')} placeholder={off ? t('Cách xử lý (bắt buộc khi lệch). Vd: trả thiếu tiền thối, đã bù 36.000đ') : t('Ghi chú, bắt buộc khi lệch hoặc yêu cầu sửa')} value={note} onChange={(e) => setNote(e.target.value)} />
      {canConfirm && (
        <button className="btn primary" disabled={busy || match === null} onClick={() => send({ stock_match: match }, t('Đã xác nhận chốt ca.'))}>
          <Icon name="check2-circle" /> {off ? t('Xác nhận đã xử lý') : t('Xác nhận')}
        </button>
      )}
      {canReopen && (
        <div className="fix-row">
          <button className="btn ghost grow" disabled={busy} onClick={reopen}>{t('Yêu cầu sửa')}</button>
          <select value={hours} aria-label={t('Hạn sửa')} onChange={(e) => setHours(Number(e.target.value))}>
            {[1, 2, 4, 6, 12, 24].map((h) => <option key={h} value={h}>{t`trong ${h} giờ`}</option>)}
          </select>
        </div>
      )}
      <Msg text={msg} />
    </div>
  );
}
