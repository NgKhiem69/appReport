// Bảng trượt dùng chung: điện thoại trượt từ dưới lên, máy tính trượt từ cạnh phải.
// dirty = đang có thay đổi chưa lưu, sẽ hỏi lại trước khi đóng
import { useEffect, useRef } from 'react';
import { Icon } from './Icon.jsx';
import { t } from './lang/index.js';

export default function Sheet({ title, onClose, dirty = false, children }) {
  const box = useRef(null);
  const close = () => {
    if (!dirty || confirm(t('Bỏ các thay đổi chưa lưu?'))) onClose();
  };
  const latest = useRef(close);
  latest.current = close;

  useEffect(() => {
    const before = document.activeElement;
    if (!box.current.contains(before)) box.current.focus();
    const esc = (e) => e.key === 'Escape' && latest.current();
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('keydown', esc);
      before?.focus?.();
    };
  }, []);

  return (
    <div className="drawer-dim" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="drawer" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={box}>
        <header>
          <b>{title}</b>
          <button type="button" className="round-btn" onClick={close} aria-label={t('Đóng')}><Icon name="x-lg" /></button>
        </header>
        {children}
      </div>
    </div>
  );
}
