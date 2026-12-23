// Nhật ký tin Zalo đã gửi: hiện 8 tin mới nhất, bấm để xem hết
import { useState } from 'react';
import { t, ts } from '../../core/lang/index.js';

const KIND = { open: t('Mở khung'), remind: t('Nhắc trễ'), missed: t('Bỏ lỡ'), result: t('Kết quả duyệt'), test: t('Tin thử'), manual: t('Gửi lại') };
const part = (iso, opts) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', ...opts });

export default function SendLog({ logs }) {
  const [all, setAll] = useState(false);
  return (
    <section className="narrow">
      <h2 className="section">{t('Tin đã gửi')}</h2>
      {!logs.length ? (
        <div className="card muted">{t('Chưa gửi tin nào.')}</div>
      ) : (
        <div className="card rows">
          {(all ? logs : logs.slice(0, 8)).map((l) => (
            <div key={l.id}>
              <time>{part(l.created_at, { hour: '2-digit', minute: '2-digit' })}<small>{part(l.created_at, { day: '2-digit', month: '2-digit' })}</small></time>
              <span className="grow">
                {KIND[l.kind] || l.kind}{l.slot_name && `: ${ts(l.slot_name)}`}
                <small>{l.branch_name}{l.error && <span className="text-red">, {ts(l.error)}</span>}</small>
              </span>
              <span className={'badge ' + (l.ok ? 'green' : 'red')}>{l.ok ? t('Đã gửi') : t('Lỗi')}</span>
            </div>
          ))}
          {!all && logs.length > 8 && <button className="link rows-more" onClick={() => setAll(true)}>{t('Xem cả')} {t`${logs.length} tin`}</button>}
        </div>
      )}
    </section>
  );
}
