// Chuông thông báo trên thanh trên cùng: đếm chưa xem, danh sách, đánh dấu đã xem / xóa
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { Icon } from './Icon.jsx';
import { t, ts } from './lang/index.js';

const CATS = {
  ve_sinh: [t('Vệ sinh'), 'brush'],
  thu_ngan: [t('Thu ngân'), 'cash-coin'],
  so_ton: [t('Sổ tồn'), 'journal-text'],
  hoi_dap: [t('Hỏi đáp'), 'chat-dots'],
};
const ORDER = ['hoi_dap', 've_sinh', 'so_ton', 'thu_ngan'];

function ago(iso) {
  const m = Math.floor((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return t('vừa xong');
  if (m < 60) return t`${m} phút`;
  if (m < 1440) return t`${Math.floor(m / 60)} giờ`;
  return t`${Math.floor(m / 1440)} ngày`;
}

function state(n) {
  const parts = [n.seen ? t('đã xem') : t('mới')];
  if (n.needs_action || n.handled) parts.push(n.handled ? t('đã xử lý') : t('chưa xử lý'));
  return parts.join(', ');
}

/** Chuông thông báo góc trên bên phải: nhân viên thấy việc của mình, quản lý thấy cả sai sót */
export default function Bell({ manager }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ items: [], unseen: 0 });
  const [unseenOnly, setUnseenOnly] = useState(false);
  const [folded, setFolded] = useState({});
  const box = useRef(null);
  const nav = useNavigate();

  const load = () => api('/notifications').then(setData).catch(() => {});
  useEffect(() => {
    load();
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!open) return;
    load();
    const close = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const seen = (ids) => api('/notifications/seen', { method: 'POST', body: ids ? { ids } : {} }).then(setData).catch(() => {});
  const clear = (ids) => {
    if (!ids && !confirm(t('Xóa hết thông báo khỏi chuông của bạn?'))) return;
    api('/notifications/clear', { method: 'POST', body: ids ? { ids } : {} }).then(setData).catch(() => {});
  };
  const go = (n) => {
    if (!n.seen) seen([n.id]);
    setOpen(false);
    if (n.link) nav(n.link);
  };

  const items = data.items.filter((n) => !unseenOnly || !n.seen);
  const groups = ORDER.map((c) => [c, items.filter((n) => n.category === c)]).filter(([, l]) => l.length);

  return (
    <div className="bell" ref={box}>
      <button className="bell-btn" onClick={() => setOpen(!open)} aria-label={t('Thông báo')}>
        <Icon name="bell" />
        {data.unseen > 0 && <span className="bell-count">{data.unseen > 99 ? '99+' : data.unseen}</span>}
      </button>
      {open && (
        <div className="bell-panel">
          <div className="bell-head">
            <b>{t('Thông báo')}</b>
            {data.unseen > 0 ? (
              <button className="link" onClick={() => seen(null)}>{t('Đánh dấu đã xem hết')}</button>
            ) : (
              <span className="muted small">{t('Đã xem hết')}</span>
            )}
            <button className={'pill' + (unseenOnly ? ' on' : '')} onClick={() => setUnseenOnly(!unseenOnly)}>
              {unseenOnly ? t('Tất cả') : t('Chưa xem')}
            </button>
            {data.items.length > 0 && (
              <button className="pill icon" onClick={() => clear(null)} title={t('Xóa hết thông báo')} aria-label={t('Xóa hết thông báo')}>
                <Icon name="trash" />
              </button>
            )}
          </div>
          <div className="bell-body">
            {!groups.length && <div className="muted bell-empty">{unseenOnly ? t('Không có thông báo chưa xem.') : t('Chưa có thông báo nào.')}</div>}
            {groups.map(([c, list]) => (
              <section key={c}>
                <div className="bell-group">
                  <span>{CATS[c][0]} ({list.length})</span>
                  <button className="link" onClick={() => clear(list.map((n) => n.id))}>{t('Xóa nhóm')}</button>
                  <button className="link" onClick={() => setFolded({ ...folded, [c]: !folded[c] })}>{folded[c] ? t('Mở') : t('Thu gọn')}</button>
                </div>
                {!folded[c] &&
                  list.map((n) => (
                    <div key={n.id} className="bell-row">
                      <button className={'bell-item' + (n.seen ? '' : ' unseen') + (n.needs_action && !n.handled ? ' todo' : '')} onClick={() => go(n)}>
                        <Icon name={CATS[c][1]} />
                        <span className="grow">
                          <b>{ts(n.title)}</b>
                          {n.body && <span className="bell-text">{n.category === 'hoi_dap' ? n.body : ts(n.body)}</span>}
                          <small>{CATS[c][0]} · {state(n)} · {ago(n.created_at)}</small>
                        </span>
                      </button>
                      <button className="bell-x" title={t('Xóa thông báo này')} aria-label={t('Xóa thông báo')} onClick={() => clear([n.id])}>
                        <Icon name="x-lg" />
                      </button>
                    </div>
                  ))}
              </section>
            ))}
          </div>
          {manager && (
            <button className="bell-foot" onClick={() => { setOpen(false); nav('/duyet'); }}>
              {t('Mở màn Chờ duyệt để duyệt nhanh nhiều mục')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
