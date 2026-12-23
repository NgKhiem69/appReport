// Đổi ngôn ngữ: tra câu tiếng Việt trong từ điển (thư mục en/), không có thì giữ nguyên tiếng Việt.
//   t('Lưu')            → 'Save'
//   t`Còn ${n} ảnh`     → '3 photos left'   (trong từ điển, chỗ điền số ghi là {})
//   ts(chữ máy chủ gửi) → dịch câu lỗi, thông báo, chỗ sai trong sổ
import { currentLang } from '../prefs.js';
import common from './en/common.js';
import reports from './en/reports.js';
import stock from './en/stock.js';
import cash from './en/cash.js';
import manage from './en/manage.js';
import help from './en/help.js';
import server from './en/server.js';

const UI = { ...common, ...reports, ...stock, ...cash, ...manage, ...help };

// Đọc 1 lần khi mở trang. Đổi ngôn ngữ thì trang tải lại (xem Settings.jsx)
export const isEn = currentLang() === 'en';

/** Điền giá trị vào {}. {2} = giá trị thứ 2, {s} = thêm "s" khi số vừa điền khác 1 */
function fill(text, args) {
  let i = 0;
  let last = null;
  return text.replace(/\{(\d*|s)\}/g, (_, k) => {
    if (k === 's') return Number(last) === 1 ? '' : 's';
    last = args[k ? k - 1 : i++];
    return last ?? '';
  });
}

export function t(key, ...args) {
  const vi = Array.isArray(key) ? key.join('{}') : key; // gọi kiểu t`…${x}…` thì key là mảng các đoạn chữ
  return fill((isEn && UI[vi]) || vi, args);
}

// ---- Chữ từ máy chủ: đã điền sẵn số và tên nên phải dò theo mẫu ----
const escape = (s) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
const patterns = Object.entries(server)
  .filter(([vi]) => vi.includes('{}'))
  .map(([vi, en]) => [new RegExp('^' + escape(vi).replaceAll('{}', '([\\s\\S]+?)') + '$'), en]);

function one(text) {
  const exact = server[text] ?? UI[text];
  if (exact) return exact;
  for (const [re, en] of patterns) {
    const m = re.exec(text);
    if (m) return fill(en, m.slice(1).map(one));
  }
  const parts = text.split(', ');
  return parts.length > 1 && parts.every((p) => server[p]) ? parts.map((p) => server[p]).join(', ') : text;
}

/** Dịch chữ máy chủ gửi về. Các ý trong thông báo ngăn nhau bằng " · " hoặc "; " nên dịch từng ý */
export const ts = (text) =>
  isEn && text ? String(text).split(/( · |; )/).map((part, i) => (i % 2 ? part : one(part))).join('') : text;
