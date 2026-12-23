// Ô chọn chi nhánh: bấm để xổ danh sách xuống rồi chọn. Dùng chung cho mọi trang, chỉ hiện với quản trị khi có từ 2 chi nhánh
import { useEffect, useRef, useState } from 'react';
import { useAuth, isAdmin } from './App.jsx';
import { Icon } from './Icon.jsx';
import { t } from './lang/index.js';

/** branch = kết quả của useBranch(); onPick: việc trang cần làm thêm sau khi đổi */
export default function BranchPicker({ branch, onPick }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const button = useRef(null);

  useEffect(() => {
    if (!open) return;
    box.current.querySelector('[aria-selected=true]')?.focus();
    const outside = (e) => !box.current.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  if (!isAdmin(user) || branch.branches.length < 2) return null;
  const options = [...(branch.one ? [] : [{ id: '', name: t('Mọi chi nhánh') }]), ...branch.branches];
  const current = options.find((b) => b.id === branch.id);

  const close = () => {
    setOpen(false);
    button.current.focus();
  };
  const choose = (id) => {
    close();
    if (id === branch.id) return;
    branch.pick(id);
    onPick?.(id);
  };
  const onKey = (e) => {
    if (!open) return;
    if (e.key === 'Escape') close();
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const list = [...box.current.querySelectorAll('[role=option]')];
    list[(list.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length].focus();
  };

  return (
    <div className="branch-picker" ref={box} onKeyDown={onKey}>
      <button ref={button} type="button" className="branch-button" aria-haspopup="listbox" aria-expanded={open} aria-label={t('Chi nhánh') + ': ' + (current?.name || '')} onClick={() => setOpen(!open)}>
        <Icon name="shop" /> <span>{current?.name}</span> <Icon name="chevron-down" />
      </button>
      {open && (
        <div className="branch-list" role="listbox" aria-label={t('Chọn chi nhánh')}>
          {options.map((b) => (
            <button key={b.id} type="button" role="option" aria-selected={b.id === branch.id} onClick={() => choose(b.id)}>
              <span>{b.name}</span> {b.id === branch.id && <Icon name="check-lg" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
