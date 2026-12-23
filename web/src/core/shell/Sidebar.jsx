// Menu trái trên máy tính
import { NavLink } from 'react-router-dom';
import { Icon } from '../Icon.jsx';
import { Avatar } from '../Avatar.jsx';
import { PAGES, managePages, tabOf } from './nav.js';
import { t } from '../lang/index.js';

function Item({ to, label, icon, count }) {
  // "Báo cáo" sáng cả khi đang ở trang Chờ duyệt hoặc xem 1 báo cáo
  return (
    <NavLink to={to} end className={({ isActive }) => 'nav-item' + (isActive || (to === '/danh-sach' && tabOf(location.pathname) === to) ? ' active' : '')}>
      <Icon name={icon} /> <span className="grow">{label}</span>
      {count > 0 && <span className="count">{count}</span>}
    </NavLink>
  );
}

export default function Sidebar({ user, books, badges, place }) {
  const manage = managePages(user);
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark"><Icon name="clipboard-check-fill" /></span> {t('Hệ thống quản trị')}
      </div>
      <NavLink to="/gui-anh" className="btn primary send-btn">
        <Icon name="camera-fill" /> {t('Gửi ảnh báo cáo')} {badges['/gui-anh'] > 0 && <span className="count">{badges['/gui-anh']}</span>}
      </NavLink>
      <nav>
        <Item to="/" {...PAGES['/']} />
        <Item to="/danh-sach" {...PAGES['/danh-sach']} count={badges['/danh-sach']} />
        {books.length > 0 && <div className="nav-group">{t('Sổ sách')}</div>}
        {books.map((p) => (
          <Item key={p.to} to={p.to} label={p.label} icon={p.icon} count={badges[p.to]} />
        ))}
        {manage.length > 0 && <div className="nav-group">{t('Quản lý quán')}</div>}
        {manage.map((p) => <Item key={p.to} to={p.to} label={p.label} icon={p.icon} count={badges[p.to]} />)}
      </nav>
      <NavLink to="/tai-khoan" className={({ isActive }) => 'me' + (isActive ? ' active' : '')}>
        <Avatar user={user} size={42} />
        <span className="grow"><b>{user.name}</b><small>{place}</small></span>
      </NavLink>
    </aside>
  );
}
