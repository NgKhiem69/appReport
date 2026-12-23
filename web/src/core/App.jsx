// Khung ứng dụng: lưu người đăng nhập (useAuth), định tuyến các trang, chặn trang theo quyền (RequireAuth)
import { createContext, useContext, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { api, getToken, setToken } from './api.js';
import Layout from './shell/Layout.jsx';
import Login from '../modules/auth/Login.jsx';
import Today from '../modules/reports/Today.jsx';
import SendPhotos from '../modules/reports/SendPhotos.jsx';
import Reports from '../modules/reports/Reports.jsx';
import Session from '../modules/reports/Session.jsx';
import ReviewQueue from '../modules/reports/ReviewQueue.jsx';
import ManageSlots from '../modules/manage/ManageSlots.jsx';
import ManageStaff from '../modules/manage/ManageStaff.jsx';
import Account from '../modules/auth/Account.jsx';
import Books from '../modules/stock/Books.jsx';
import StockBook from '../modules/stock/StockBook.jsx';
import StockPrint from '../modules/stock/StockPrint.jsx';
import ZaloPage from '../modules/zalo/ZaloPage.jsx';
import Cashier from '../modules/cash/Cashier.jsx';
import AiPage from '../modules/assistant/AiPage.jsx';
import { t } from './lang/index.js';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export const isManager = (u) => !!u && (u.roles.includes('admin') || u.roles.includes('manager'));
export const isAdmin = (u) => !!u && u.roles.includes('admin');

function RequireAuth({ children, manager }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (!user) return <Navigate to={'/dang-nhap?next=' + encodeURIComponent(loc.pathname + loc.search)} replace />;
  if (manager && !isManager(user)) return <Navigate to="/" replace />;
  return children;
}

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
        <Route path="/so-ton/in/:code" element={<RequireAuth><StockPrint /></RequireAuth>} />
        <Route
          element={
            <RequireAuth>
              <Layout />
            </RequireAuth>
          }
        >
          <Route index element={<Today />} />
          <Route path="gui-anh" element={<SendPhotos />} />
          <Route path="bao-cao" element={<Session />} />
          <Route path="danh-sach" element={<Reports />} />
          <Route path="tai-khoan" element={<Account />} />
          <Route path="so-sach" element={<Books />} />
          <Route path="so-ton-bar" element={<StockBook key="bar" book="bar" />} />
          <Route path="so-ton-quay" element={<StockBook key="quay" book="quay" />} />
          <Route path="duyet" element={<RequireAuth manager><ReviewQueue /></RequireAuth>} />
          <Route path="khung-bao-cao" element={<RequireAuth manager><ManageSlots /></RequireAuth>} />
          <Route path="nhan-vien" element={<RequireAuth manager><ManageStaff /></RequireAuth>} />
          <Route path="thu-ngan" element={<Cashier />} />
          <Route path="zalo" element={<RequireAuth manager><ZaloPage /></RequireAuth>} />
          <Route path="tro-ly-ai" element={<RequireAuth manager><AiPage /></RequireAuth>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthCtx.Provider>
  );
}
