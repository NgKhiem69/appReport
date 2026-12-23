// Thanh 5 nút dưới cùng trên điện thoại; nút giữa (máy ảnh) là gửi ảnh báo cáo
import { useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Icon } from '../Icon.jsx';
import { usePrefs } from '../prefs.js';
import { PAGES, TABS, tabOf } from './nav.js';
import { t } from '../lang/index.js';

/** Vị trí viên màu nằm dưới tab đang chọn, đo từ chính nút đó */
function usePill(active, style, books) {
  const box = useRef(null);
  const [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    const el = box.current;
    const measure = () => {
      const tab = el.querySelector('.tb-item[aria-current]');
      if (!tab) return setPos(null);
      const w = style === 'label' ? tab.offsetWidth : style === 'fill' ? 22 : 48;
      const x = tab.getBoundingClientRect().left - el.getBoundingClientRect().left + (tab.offsetWidth - w) / 2;
      setPos({ width: w, transform: `translateX(${x}px)` });
    };
    measure();
    const ro = new ResizeObserver(measure); // nút đổi bề rộng khi mở nhãn hoặc xoay máy
    el.querySelectorAll('.tb-item').forEach((t) => ro.observe(t));
    return () => ro.disconnect();
  }, [active, style, books]);
  return [box, pos];
}

export default function TabBar({ badges, books }) {
  const { pathname } = useLocation();
  const { bar } = usePrefs();
  const active = tabOf(pathname);
  const [box, pill] = usePill(active, bar, books);

  const tab = (to) => (
    <Link key={to} to={to} className="tb-item" aria-current={active === to ? 'page' : undefined}>
      <span className="tb-icon">
        <Icon name={PAGES[to].icon + (active === to ? '-fill' : '')} />
        {badges[to] > 0 && <span className="count">{badges[to]}</span>}
      </span>
      <span className="tb-label">{PAGES[to].label}</span>
    </Link>
  );
  return (
    <nav className="tabbar" aria-label={t('Thanh chính')}>
      <div className="tb-bg" />
      <svg className="tb-swell" viewBox="0 0 138 24" aria-hidden="true"><path d="M0 24C24 24 30 0 69 0s45 24 69 24z" /></svg>
      <div className="tb-row" ref={box}>
        {pill && <span className="tb-pill" style={pill} />}
        <div className="tb-half">{TABS.slice(0, 2).filter((to) => books || to !== '/so-sach').map(tab)}</div>
        <Link to="/gui-anh" className="tb-cam" aria-current={active === '/gui-anh' ? 'page' : undefined}>
          <span className="tb-disc"><Icon name="camera-fill" /></span>
          {badges['/gui-anh'] > 0 && <span className="count">{badges['/gui-anh']}</span>}
          <span className="tb-label">{t('Gửi ảnh')}</span>
        </Link>
        <div className="tb-half">{TABS.slice(3).map(tab)}</div>
      </div>
    </nav>
  );
}
