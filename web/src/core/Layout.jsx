// Bố cục chung: menu bên trái (theo vai trò), thanh trên cùng, chọn chi nhánh, nút trợ lý AI
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, isManager } from './App.jsx';
import { ROLE_LABEL, api } from './api.js';
import { Icon } from './Icon.jsx';
import Bell from './Bell.jsx';
import { Avatar } from './Avatar.jsx';
import ChatBox from '../modules/assistant/ChatBox.jsx';

const TITLES = {
  '/': 'Việc hôm nay',
  '/bao-cao': 'Gửi báo cáo ca',
  '/danh-sach': 'Danh sách báo cáo',
  '/duyet': 'Duyệt báo cáo',
  '/khung-bao-cao': 'Khung báo cáo & ảnh mẫu',
  '/nhan-vien': 'Nhân viên & chi nhánh',
  '/tai-khoan': 'Tài khoản của tôi',
  '/so-ton-bar': 'Sổ tồn bar',
  '/zalo': 'Kết nối Zalo',
  '/thu-ngan': 'Thu ngân',
  '/so-ton-quay': 'Sổ tồn quầy',
  '/tro-ly-ai': 'Trợ lý AI',
};

export default function Layout() {
  const { user, logout } = useAuth();
  const loc = useLocation();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [loc.pathname, loc.search]);
  // Quản lý: số phiếu chốt ca bị lệch đang chờ xác nhận
  const [cashAlerts, setCashAlerts] = useState(0);
  useEffect(() => {
    if (!isManager(user)) return;
    const load = () => api('/cash/pending-count').then((d) => setCashAlerts(d.count)).catch(() => {});
    load();
    const id = setInterval(load, 60000);
    return () => clearInterval(id);
  }, [user, loc.pathname, loc.search]);

  const roles = user.roles.map((r) => ROLE_LABEL[r] || r).join(', ');
  const Item = ({ to, children }) => (
    <NavLink to={to} end className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
      {children}
    </NavLink>
  );

  return (
    <div className={'shell' + (open ? ' nav-open' : '')}>
      <aside className="sidebar">
        <div className="brand">
          <img src="/logo-mark.png" alt="" className="logo-img" /> Heritage Quản trị
        </div>
        <div className="scope">
          <small>Phạm vi</small>
          <b>{user.branch_name || 'Tất cả chi nhánh'}</b>
        </div>
        <nav>
          <Item to="/"><Icon name="house" /> Việc hôm nay</Item>
          <Item to="/danh-sach"><Icon name="card-checklist" /> Danh sách báo cáo</Item>
          {(isManager(user) || user.roles.includes('cashier')) && (
            <Item to="/thu-ngan">
              <Icon name="cash-coin" /> Thu ngân
              {cashAlerts > 0 && <span className="nav-count" title="Phiếu chốt ca bị lệch chờ xác nhận">{cashAlerts}</span>}
            </Item>
          )}
          <div className="nav-group">Sổ sách</div>
          {(isManager(user) || user.roles.includes('barista')) && <Item to="/so-ton-bar"><Icon name="cup-straw" /> Sổ tồn bar</Item>}
          <Item to="/so-ton-quay"><Icon name="receipt" /> Sổ tồn quầy</Item>
          {isManager(user) && (
            <>
              <div className="nav-group">Quản lý</div>
              <Item to="/duyet"><Icon name="check2-square" /> Duyệt báo cáo</Item>
              <Item to="/khung-bao-cao"><Icon name="images" /> Khung & ảnh mẫu</Item>
              <Item to="/nhan-vien"><Icon name="people" /> Nhân viên</Item>
              <Item to="/zalo"><Icon name="chat-dots" /> Kết nối Zalo</Item>
              <Item to="/tro-ly-ai"><Icon name="robot" /> Trợ lý AI</Item>
            </>
          )}
        </nav>
        <div className="me" onClick={() => nav('/tai-khoan')}>
          <Avatar user={user} />
          <div>
            <b>{user.name}</b>
            <small>{roles}</small>
          </div>
        </div>
        <button className="btn ghost small logout" onClick={logout}>
          <Icon name="box-arrow-right" /> Đăng xuất
        </button>
      </aside>
      <div className="backdrop" onClick={() => setOpen(false)} />
      <main>
        <header className="topbar">
          <button className="menu-btn" onClick={() => setOpen(!open)} aria-label="Menu">
            <Icon name="list" />
          </button>
          <h1>{TITLES[loc.pathname] || ''}</h1>
          <Bell manager={isManager(user)} />
        </header>
        <div className="content">
          <Outlet />
        </div>
      </main>
      <ChatBox />
    </div>
  );
}
