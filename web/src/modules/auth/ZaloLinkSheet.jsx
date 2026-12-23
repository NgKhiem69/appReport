// Bảng liên kết Zalo: lấy mã 6 số, nhắn mã đó cho bot của quán để hỏi trợ lý AI ngay trên Zalo
import { useEffect, useState } from 'react';
import { api } from '../../core/api.js';
import Sheet from '../../core/Sheet.jsx';
import { useSave } from '../../core/Form.jsx';
import { t } from '../../core/lang/index.js';

export default function ZaloLinkSheet({ onClose }) {
  const [zalo, setZalo] = useState(null);
  const [code, setCode] = useState('');
  const { busy, err, run } = useSave();
  const load = () => run(async () => setZalo((await api('/assistant')).zalo));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Đã lấy mã thì cứ 4 giây hỏi lại xem bot nhận được mã chưa
  useEffect(() => {
    if (!code || zalo?.linked) return;
    const t = setInterval(() => api('/assistant').then((d) => setZalo(d.zalo)).catch(() => {}), 4000);
    return () => clearInterval(t);
  }, [code, zalo?.linked]);

  const bot = zalo?.bot_name || t('bot của quán');
  const getCode = () => run(async () => setCode((await api('/assistant/zalo-link', { method: 'POST' })).code));
  const unlink = () => confirm(t('Hủy liên kết Zalo?')) && run(async () => {
    setZalo((await api('/assistant/zalo-link', { method: 'DELETE' })).zalo);
    setCode('');
  });

  return (
    <Sheet title={t('Hỏi trợ lý AI trên Zalo')} onClose={onClose}>
      {err && <div className="error">{err}</div>}
      {!zalo ? (
        !err && <div className="muted">{t('Đang tải…')}</div>
      ) : zalo.linked ? (
        <>
          <div className="notice good">{t('Đã liên kết. Nhắn')} {bot} {t('trên Zalo để hỏi.')}</div>
          <button className="btn danger sheet-save" disabled={busy} onClick={unlink}>{t('Hủy liên kết')}</button>
        </>
      ) : !zalo.bot_enabled ? (
        <div className="notice">{t('Quán chưa bật trợ lý AI trên Zalo. Bạn vẫn hỏi được ngay trong app bằng nút robot ở trên cùng.')}</div>
      ) : (
        <>
          {code && <div className="card link-code"><b>{code}</b><span className="muted">{t('Mã dùng trong 15 phút')}</span></div>}
          <ol className="link-steps">
            <li>{t('Bấm lấy mã 6 số.')}</li>
            <li>{t('Mở Zalo, nhắn mã đó cho')} {bot}.</li>
            <li>{t('Bot báo đã liên kết là hỏi được ngay.')}</li>
          </ol>
          <button className="btn primary sheet-save" disabled={busy} onClick={getCode}>{code ? t('Lấy mã khác') : t('Lấy mã')}</button>
        </>
      )}
    </Sheet>
  );
}
