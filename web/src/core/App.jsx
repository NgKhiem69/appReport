// Khung ứng dụng: lưu người đăng nhập (useAuth), định tuyến các trang, chặn trang theo quyền (RequireAuth)
import { createContext, useContext, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { api, getToken, setToken } from './api.js';
import Layout from './shell/Layout.jsx';
import Login from '../modules/auth/Login.jsx';
import Today from '../modules/reports/Today.jsx';
import Reports from '../modules/reports/Reports.jsx';
import Session from '../modules/reports/Session.jsx';
import ReviewQueue from '../modules/reports/ReviewQueue.jsx';
import ManageSlots from '../modules/manage/ManageSlots.jsx';
import ManageStaff from '../modules/manage/ManageStaff.jsx';
import Account from '../modules/auth/Account.jsx';
import Stock, { DishPage } from '../modules/stock/Stock.jsx';
import Hours from '../modules/hours/Hours.jsx';
import { EntriesPage, FundsPage } from '../modules/money/Money.jsx';
import Cakes from '../modules/daily/Cakes.jsx';
import Fridge from '../modules/daily/Fridge.jsx';
import Daily from '../modules/daily/Daily.jsx';
import ZaloPage from '../modules/zalo/ZaloPage.jsx';
import { t } from './lang/index.js';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export const isManager = (u) => !!u && (u.roles.includes('admin') || u.roles.includes('manager'));
export const isAdmin = (u) => !!u && u.roles.includes('admin');

function RequireAuth({ children, manager, admin }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (!user) return <Navigate to={'/dang-nhap?next=' + encodeURIComponent(loc.pathname + loc.search)} replace />;
  if ((manager && !isManager(user)) || (admin && !isAdmin(user))) return <Navigate to="/" replace />;
  return children;
}
/** Trang ghi sổ của nhân viên. Quản lý mở link này thì sang trang quản lý có cùng nội dung */
const StaffPage = ({ children, to }) => (isManager(useAuth().user) ? <Navigate to={to} replace /> : children);

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());

  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => setToken(null))
      .finally(() => setReady(true));
  }, []);

  const login = (token, u) => {
    setToken(token);
    setUser(u);
  };
  const logout = () => {
    setToken(null);
    setUser(null);
  };

  if (!ready) return <div className="center muted">{t('Đang tải…')}</div>;

  return (
    <AuthCtx.Provider value={{ user, login, logout, setUser }}>
      <Routes>
        <Route path="/dang-nhap" element={<Login />} />
        <Route
          element={
            <RequireAuth>
              <Layout />
            </RequireAuth>
          }
        >
          <Route index element={<Today />} />
          <Route path="bao-cao" element={<Session />} />
          <Route path="danh-sach" element={<Reports />} />
          <Route path="tai-khoan" element={<Account />} />
          <Route path="so-banh" element={<StaffPage to="/banh-tu-lanh"><Cakes /></StaffPage>} />
          <Route path="so-tu-lanh" element={<StaffPage to="/banh-tu-lanh?muc=tu-lanh"><Fridge /></StaffPage>} />
          <Route path="banh-tu-lanh" element={<RequireAuth manager><Daily /></RequireAuth>} />
          <Route path="so-ton-kho" element={<RequireAuth manager><Stock /></RequireAuth>} />
          <Route path="duyet" element={<RequireAuth manager><ReviewQueue /></RequireAuth>} />
          <Route path="khung-bao-cao" element={<RequireAuth manager><ManageSlots /></RequireAuth>} />
          <Route path="nhan-vien" element={<RequireAuth manager><ManageStaff /></RequireAuth>} />
          <Route path="cham-cong" element={<RequireAuth manager><Hours /></RequireAuth>} />
          <Route path="mon" element={<RequireAuth manager><DishPage /></RequireAuth>} />
          <Route path="thu-chi" element={<RequireAuth admin><EntriesPage /></RequireAuth>} />
          <Route path="quy" element={<RequireAuth admin><FundsPage /></RequireAuth>} />
          <Route path="tai-chinh" element={<Navigate to="/" replace />} /> {/* trang Lãi lỗ cũ, nay là Tổng quan */}
          <Route path="zalo" element={<RequireAuth manager><ZaloPage /></RequireAuth>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthCtx.Provider>
  );
}
