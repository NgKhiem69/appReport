// Thanh nút dưới cùng trên điện thoại, chỉ nhân viên có
import { useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Icon } from '../Icon.jsx';
import { usePrefs } from '../prefs.js';
import { pageAt, tabPages } from './nav.js';
import { t } from '../lang/index.js';

/** Vị trí viên màu nằm dưới tab đang chọn, đo từ chính nút đó */
function usePill(active, style) {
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
  }, [active, style]);
  return [box, pos];
}

export default function TabBar({ user, badges }) {
  const { pathname } = useLocation();
  const { bar } = usePrefs();
  const active = pageAt(user, pathname).tab;
  const [box, pill] = usePill(active, bar);

  return (
    <nav className="tabbar" aria-label={t('Thanh chính')}>
      <div className="tb-bg" />
      <div className="tb-row" ref={box}>
        {pill && <span className="tb-pill" style={pill} />}
        {tabPages().map(({ to, icon, label, short }) => (
          <Link key={to} to={to} className="tb-item" aria-current={active === to ? 'page' : undefined}>
            <span className="tb-icon">
              <Icon name={icon + (active === to ? '-fill' : '')} />
              {badges[to] > 0 && <span className="count">{badges[to]}</span>}
            </span>
            <span className="tb-label">{short || label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
