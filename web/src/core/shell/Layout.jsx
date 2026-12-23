// Bố cục chung: máy tính có menu trái, điện thoại có thanh 5 nút; thanh trên cùng có trợ lý AI, chuông, cài đặt
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, isManager } from '../App.jsx';
import { ROLE_LABEL, api, todayVN } from '../api.js';
import { Icon } from '../Icon.jsx';
import Bell from '../Bell.jsx';
import ChatBox from '../../modules/assistant/ChatBox.jsx';
import { needsPhotos } from '../../modules/reports/state.js';
import { useSavedBranch } from '../branch.js';
import { PAGES, bookPages, pageBadges } from './nav.js';
import Sidebar from './Sidebar.jsx';
import TabBar from './TabBar.jsx';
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

/** Quản lý: số việc đang chờ ở mỗi trang { review, cash, bar, quay, question }, tải lại mỗi phút và khi đổi trang */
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

/** Mở lại app sau khi để nền: hỏi máy chủ xem quản trị có vừa bật / tắt sổ nào không */
function useFreshBooks(user, setUser) {
  useEffect(() => {
    const check = () => {
      if (document.hidden) return;
      api('/auth/me')
        .then((d) => JSON.stringify(d.user.books) !== JSON.stringify(user.books) && setUser(d.user))
        .catch(() => {});
    };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [user, setUser]);
}

export default function Layout() {
  const { user, setUser } = useAuth();
  useFreshBooks(user, setUser);
  const { pathname } = useLocation();
  const nav = useNavigate();
  const [settings, setSettings] = useState(false);
  const [chat, setChat] = useState(false);
  const branch = useSavedBranch();
  const all = useToday(pathname);
  // Quản trị đang chọn 1 chi nhánh: trang chủ, trang gửi ảnh và số trên menu chỉ tính chi nhánh đó
  const today = useMemo(
    () => (branch && all.data ? { ...all, data: { ...all.data, sessions: all.data.sessions.filter((s) => s.branch_id === branch) } } : all),
    [all.data, all.err, branch], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const work = useWork(user, pathname, branch);
  const todo = useMemo(() => (today.data?.sessions || []).filter(needsPhotos).length, [today.data]);
  const badges = pageBadges(todo, work);
  const books = bookPages(user, branch);

  useEffect(() => {
    setSettings(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  const page = PAGES[pathname];
  // Về trang vừa xem; mở thẳng từ link Zalo thì chưa có trang trước, về trang cha
  const goBack = () => (window.history.state?.idx > 0 ? nav(-1) : nav(page.back, { replace: true }));
  const home = pathname === '/';
  const place = `${user.branch_name || t('Tất cả chi nhánh')} · ${user.roles.map((r) => ROLE_LABEL[r] || r).join(', ')}`;

  return (
    <div className="shell">
      <Sidebar user={user} books={books} badges={badges} place={place} />
      <main>
        <header className="topbar">
          {page?.back && (
            <button className={'round-btn' + (pathname === '/bao-cao' ? '' : ' only-phone')} onClick={goBack} aria-label={t('Quay lại')}><Icon name="chevron-left" /></button>
          )}
          <div className="topbar-title">
            <h1>{home ? t`Chào ${shortName(user.name)}` : page?.label}</h1>
            {home && <small>{place}</small>}
          </div>
          <button className={'round-btn' + (page?.back ? ' only-desk' : '')} onClick={() => setChat(true)} aria-label={t('Hỏi trợ lý AI')} title={t('Hỏi trợ lý AI')}><Icon name="robot" /></button>
          <Bell manager={isManager(user)} />
          <button className="round-btn" onClick={() => setSettings(true)} aria-label={t('Cài đặt')} title={t('Cài đặt')}><Icon name="gear" /></button>
        </header>
        <div className="content">
          <Outlet context={{ ...today, badges, books }} />
        </div>
      </main>
      {/* Đang gửi ảnh thì ẩn thanh tab, nhường chỗ cho nút Gửi báo cáo */}
      {pathname !== '/bao-cao' && <TabBar badges={badges} books={books.length > 0} />}
      <ChatBox open={chat} setOpen={setChat} />
      {settings && <Settings onClose={() => setSettings(false)} />}
    </div>
  );
}
