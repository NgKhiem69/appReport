// Bố cục chung. Máy tính: menu trái. Điện thoại: nhân viên có thanh nút dưới cùng, quản lý có nút 3 gạch mở menu từ bên trái
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, isManager } from '../App.jsx';
import { ROLE_LABEL, api, todayVN } from '../api.js';
import { Icon } from '../Icon.jsx';
import Bell from '../Bell.jsx';
import { needsPhotos } from '../../modules/reports/state.js';
import { useSavedBranch } from '../branch.js';
import { canQuickAdd, pageAt, pageBadges } from './nav.js';
import Sidebar from './Sidebar.jsx';
import TabBar from './TabBar.jsx';
import QuickAdd from '../../modules/money/QuickAdd.jsx';
import Settings from './Settings.jsx';
import { t } from '../lang/index.js';

/** Tên gọi trong lời chào: hai chữ cuối, vd "Nguyễn Quốc Bảo" → "Quốc Bảo". Tên chức danh ("Quản trị hệ thống") thì giữ nguyên */
function shortName(name) {
  const last = String(name || '').trim().split(/\s+/).slice(-2);
  return last.every((w) => w[0] !== w[0]?.toLowerCase()) ? last.join(' ') : name;
}

/** Khung báo cáo hôm nay của người đăng nhập, tự tải lại mỗi 30 giây và khi đổi trang */
function useToday(path) {
  const [today, setToday] = useState({ data: null, err: '' });
  const load = useCallback(
    () =>
      api('/sessions?mine=1&date=' + todayVN())
        .then((data) => setToday({ data, err: '' }))
        .catch((e) => setToday((t) => ({ ...t, err: e.message }))),
    [],
  );
  useEffect(() => {
    load();
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, [load, path]);
  return { ...today, reload: load };
}

/** Quản lý: số việc đang chờ { review }, tải lại mỗi phút và khi đổi trang */
function useWork(user, path, branch) {
  const [work, setWork] = useState({});
  useEffect(() => {
    if (!isManager(user)) return;
    const load = () => api('/todo' + (branch ? '?branch_id=' + branch : '')).then(setWork).catch(() => {});
    load();
    const id = setInterval(load, 60000);
    return () => clearInterval(id);
  }, [user, path, branch]);
  return work;
}

export default function Layout() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const nav = useNavigate();
  const [settings, setSettings] = useState(false);
  const [menu, setMenu] = useState(false); // menu 3 gạch của quản lý trên điện thoại
  const manager = isManager(user);
  const branch = useSavedBranch();
  const all = useToday(pathname);
  // Quản trị đang chọn 1 chi nhánh: trang chủ và số trên menu chỉ tính chi nhánh đó
  const today = useMemo(
    () => (branch && all.data ? { ...all, data: { ...all.data, sessions: all.data.sessions.filter((s) => s.branch_id === branch) } } : all),
    [all.data, all.err, branch], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const work = useWork(user, pathname, branch);
  const todo = useMemo(() => (today.data?.sessions || []).filter(needsPhotos).length, [today.data]);
  const badges = pageBadges(user, todo, work);

  useEffect(() => {
    setSettings(false);
    setMenu(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  const page = pageAt(user, pathname);
  // Về trang vừa xem; mở thẳng từ link Zalo thì chưa có trang trước, về trang cha
  const goBack = () => (window.history.state?.idx > 0 ? nav(-1) : nav(page.back, { replace: true }));
  const home = pathname === '/';
  const place = `${user.branch_name || t('Tất cả chi nhánh')} · ${user.roles.map((r) => ROLE_LABEL[r] || r).join(', ')}`;

  return (
    <div className="shell">
      <Sidebar user={user} badges={badges} place={place} open={menu} onClose={() => setMenu(false)} />
      <main>
        <header className="topbar">
          {manager && !page.back && (
            <button className="round-btn only-phone menu-btn" onClick={() => setMenu(true)} aria-label={t('Mở menu')} aria-expanded={menu}>
              <Icon name="list" />{badges['/danh-sach'] > 0 && <span className="count">{badges['/danh-sach']}</span>}
            </button>
          )}
          {page.back && (
            <button className={'round-btn' + (pathname === '/bao-cao' ? '' : ' only-phone')} onClick={goBack} aria-label={t('Quay lại')}><Icon name="chevron-left" /></button>
          )}
          <div className="topbar-title">
            <h1>{home && !manager ? t`Chào ${shortName(user.name)}` : page.label}</h1>
            {home && !manager && <small>{place}</small>}
          </div>
          <Bell manager={manager} />
          <button className="round-btn" onClick={() => setSettings(true)} aria-label={t('Cài đặt')} title={t('Cài đặt')}><Icon name="gear" /></button>
        </header>
        <div className="content">
          <Outlet context={{ ...today, badges }} />
        </div>
      </main>
      {/* Thanh dưới chỉ nhân viên có. Đang gửi ảnh thì ẩn, nhường chỗ cho nút Gửi báo cáo */}
      {!manager && pathname !== '/bao-cao' && <TabBar user={user} badges={badges} />}
      {canQuickAdd(user, pathname) && <QuickAdd />}
      {settings && <Settings manager={manager} onClose={() => setSettings(false)} />}
    </div>
  );
}
