// Cài đặt giao diện của từng máy (màu chủ đạo, nền sáng / tối, kiểu thanh tab, ngôn ngữ): lưu trong localStorage
import { useSyncExternalStore } from 'react';

const KEY = 'sr_ui';
const DEFAULTS = { color: 'la', mode: 'light', bar: 'pill', lang: 'vi' };

// [nền nút, chữ trên nút, chữ màu chủ đạo trên nền sáng, tên]
export const COLORS = {
  la: ['#bbd0ae', '#2c3f25', '#3d5a33', 'Lá'],
  bien: ['#a9cbe0', '#16384d', '#1f5474', 'Biển'],
  dat: ['#f0b79a', '#592510', '#8a3d1c', 'Đất'],
  nang: ['#f2d27a', '#4b3700', '#6e5200', 'Nắng'],
  hong: ['#edb5c3', '#5b1b2e', '#8c2f4b', 'Hồng'],
  tim: ['#cabde9', '#35245f', '#543c93', 'Tím'],
};
export const MODES = [['light', 'Sáng'], ['dark', 'Tối'], ['auto', 'Theo máy']];
export const BARS = [['pill', 'Viên nổi'], ['label', 'Mở nhãn'], ['fill', 'Tô icon']];
export const LANGS = [['vi', 'Tiếng Việt'], ['en', 'English']];

const read = () => {
  try {
    const v = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
    return COLORS[v.color] ? v : { ...v, color: DEFAULTS.color };
  } catch {
    return DEFAULTS;
  }
};

let prefs = read();
const listeners = new Set();
const systemDark = matchMedia('(prefers-color-scheme: dark)');

/** Ghi lựa chọn vào thẻ <html>; theme.css dựa vào đó để đổi màu cả trang */
export function applyPrefs() {
  const root = document.documentElement;
  const dark = prefs.mode === 'dark' || (prefs.mode === 'auto' && systemDark.matches);
  const [ac, aci, act] = COLORS[prefs.color];
  root.dataset.mode = dark ? 'dark' : 'light';
  root.dataset.bar = prefs.bar;
  root.lang = prefs.lang;
  root.style.setProperty('--ac', ac);
  root.style.setProperty('--aci', aci);
  root.style.setProperty('--act', dark ? ac : act);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#1c1d1a' : '#e5dfd5');
}
systemDark.addEventListener('change', applyPrefs);

export function setPref(key, value) {
  prefs = { ...prefs, [key]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* trình duyệt chặn lưu: vẫn đổi màu cho lần mở này */
  }
  applyPrefs();
  listeners.forEach((f) => f());
}

/** Đổi ngôn ngữ rồi tải lại trang, để mọi nhãn (kể cả nhãn khai báo đầu file) được dịch lại */
export function setLang(lang) {
  if (lang === prefs.lang) return;
  setPref('lang', lang);
  location.reload();
}
export const currentLang = () => prefs.lang;

export const usePrefs = () =>
  useSyncExternalStore(
    (f) => (listeners.add(f), () => listeners.delete(f)),
    () => prefs,
  );
