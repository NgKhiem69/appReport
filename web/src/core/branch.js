// Chi nhánh đang xem của quản trị: chọn ở 1 trang là mọi trang khác đổi theo. Lưu trong trình duyệt nên lần sau mở lại vẫn nhớ
import { useEffect, useState, useSyncExternalStore } from 'react';
import { api } from './api.js';
import { useAuth, isAdmin } from './App.jsx';
import { bookOn } from './books.js';

const KEY = 'sr_branch';
const read = () => {
  try {
    return Number(localStorage.getItem(KEY)) || '';
  } catch {
    return '';
  }
};

let saved = read(); // '' = mọi chi nhánh
let known = []; // danh sách chi nhánh tải lần gần nhất, để đổi trang không bị nháy
const listeners = new Set();

export function saveBranch(id) {
  saved = id;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* trình duyệt chặn lưu: vẫn nhớ cho lần mở này */
  }
  listeners.forEach((f) => f());
}

/** Chi nhánh quản trị đã lưu ('' = mọi chi nhánh). Người khác luôn là '' vì máy chủ tự lọc theo chi nhánh của họ */
export function useSavedBranch() {
  const { user } = useAuth();
  const id = useSyncExternalStore((f) => (listeners.add(f), () => listeners.delete(f)), () => saved);
  return isAdmin(user) ? id : '';
}

/**
 * Dùng ở trang có ô chọn chi nhánh. one = trang chỉ xem được từng chi nhánh (sổ tồn, thu ngân…):
 * khi đang lưu "Mọi chi nhánh" thì trang đó hiện chi nhánh đầu tiên (trang sổ: đầu tiên có dùng sổ đó, book = bar | quay | cash).
 */
export function useBranch({ one = false, book } = {}) {
  const { user } = useAuth();
  const savedId = useSavedBranch();
  const [branches, setBranches] = useState(known);
  const [viewing, setViewing] = useState(null); // mở phiếu của chi nhánh khác từ thông báo: chỉ đổi ở trang này, không lưu

  const refresh = () =>
    api('/branches').then((d) => {
      known = d.branches;
      setBranches(known);
      if (isAdmin(user) && saved && !known.some((b) => b.id === saved)) saveBranch(''); // chi nhánh đã lưu vừa bị xóa
    });
  useEffect(() => { refresh().catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const first = user.branch_id || ((book && branches.find((b) => bookOn(user, book, b.id))) || branches[0])?.id || '';
  const id = !isAdmin(user) ? user.branch_id || '' : viewing ?? (savedId || (one ? first : ''));
  return {
    id,
    branches,
    one,
    refresh,
    view: setViewing,
    pick: (v) => {
      setViewing(null);
      saveBranch(v);
    },
  };
}
