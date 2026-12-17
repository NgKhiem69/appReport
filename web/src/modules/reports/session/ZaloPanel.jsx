// Xem trước và gửi tin Zalo của phiên báo cáo (quản lý)
import { useState } from 'react';
import { api, hhmm } from '../../../core/api.js';
import { ERR, Msg } from '../../../core/Icon.jsx';

export default function ZaloPanel({ code, notifiedAt }) {
  const [preview, setPreview] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (preview) return setPreview(null);
    try {
      setPreview(await api(`/zalo/sessions/${code}/preview`));
    } catch (e) {
      setMsg(ERR + e.message);
    }
  };
  const resend = async () => {
    if (!confirm('Gửi lại tin báo cáo này vào nhóm Zalo của chi nhánh?')) return;
    setBusy(true);
    setMsg('');
    try {
      await api(`/zalo/sessions/${code}/send`, { method: 'POST' });
      setMsg('Đã gửi vào nhóm Zalo.');
    } catch (e) {
      setMsg(ERR + e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <div className="item-head">
        <div className="grow">
          <b>Tin Zalo</b>
          <div className="muted small">{notifiedAt ? `Đã gửi vào nhóm lúc ${hhmm(notifiedAt)}` : 'Chưa gửi vào nhóm'}</div>
        </div>
        <button className="btn small ghost" onClick={toggle}>
          {preview ? 'Ẩn' : 'Xem trước'}
        </button>
        <button className="btn small" disabled={busy} onClick={resend}>
          {busy ? 'Đang gửi…' : 'Gửi lại vào nhóm'}
        </button>
      </div>
      <Msg text={msg} />
      {preview && (
        <div className="zalo-preview">
          <img src={preview.image} alt="Ảnh QR gửi Zalo" />
          <pre>{preview.text}</pre>
        </div>
      )}
    </div>
  );
}
