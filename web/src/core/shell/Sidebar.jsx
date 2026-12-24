// Menu trái. Máy tính luôn hiện; điện thoại chỉ hiện khi quản lý bấm nút 3 gạch (open)
import { useEffect, useRef } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Icon } from '../Icon.jsx';
import { Avatar } from '../Avatar.jsx';
import { menuGroups, pageAt } from './nav.js';
import { t } from '../lang/index.js';

export default function Sidebar({ user, badges, place, open, onClose }) {
  const { pathname } = useLocation();
  const { tab } = pageAt(user, pathname);
  const box = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement;
    box.current.focus();
    const esc = (e) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('keydown', esc);
      before?.focus?.();
    };
  }, [open]);

  // Đang xem trang con (vd 1 báo cáo) thì mục cha vẫn sáng
  const item = ({ to, label, icon }) => (
    <Link key={to} to={to} className={'nav-item' + (to === tab ? ' active' : '')} aria-current={to === tab ? 'page' : undefined} onClick={onClose}>
      <Icon name={icon} /> <span className="grow">{label}</span>
      {badges[to] > 0 && <span className="count">{badges[to]}</span>}
    </Link>
  );
  return (
    <>
      {open && <div className="menu-dim" onClick={onClose} />}
      <aside className={'sidebar' + (open ? ' open' : '')} ref={box} tabIndex={-1} aria-label={t('Menu')}>
        <div className="brand">
          <span className="brand-mark"><Icon name="clipboard-check-fill" /></span> <span className="grow">{t('Hệ thống quản trị')}</span>
          <button type="button" className="icon-btn only-phone" onClick={onClose} aria-label={t('Đóng')}><Icon name="x-lg" /></button>
        </div>
        <nav>
          {menuGroups(user).map(({ title, pages }) => (
            <div key={title}>
              {title && <div className="nav-group">{title}</div>}
              {pages.map(item)}
            </div>
          ))}
        </nav>
        <NavLink to="/tai-khoan" className={({ isActive }) => 'me' + (isActive ? ' active' : '')} onClick={onClose}>
          <Avatar user={user} size={42} />
          <span className="grow"><b>{user.name}</b><small>{place}</small></span>
        </NavLink>
      </aside>
    </>
  );
}
