// Gọi API (tự gắn token đăng nhập), định dạng ngày giờ theo giờ Việt Nam, nhãn cờ cảnh báo
import { t, ts } from './lang/index.js';
const KEY = 'sr_token';

export const getToken = () => localStorage.getItem(KEY);
export const setToken = (t) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY));

export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = 'Bearer ' + token;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch('/api' + path, { method, headers, body: payload });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) {
    setToken(null);
    const next = encodeURIComponent(location.pathname + location.search);
    location.href = '/dang-nhap?next=' + next;
    throw new Error(ts(data.error) || t('Phiên đăng nhập hết hạn'));
  }
  if (!res.ok) throw new Error(ts(data.error) || t('Lỗi ') + res.status);
  return data;
}

export const ROLE_LABEL = {
  admin: t('Quản trị'),
  manager: t('Quản lý'),
  barista: t('Pha chế'),
  server: t('Phục vụ'),
  cashier: t('Thu ngân'),
};
export const STAFF_ROLES = ['barista', 'server', 'cashier'];

export const STATE_LABEL = {
  chua_mo: t('Chưa mở'),
  dang_mo: t('Đang mở'),
  tre: t('Đang trễ'),
  het_gio: t('Hết giờ'),
};

export const SUB_LABEL = {
  none: t('Chưa nộp'),
  draft: t('Đang làm'),
  pending: t('Chờ duyệt'),
  approved: t('Đạt'),
  rejected: t('Không đạt'),
};

export const FLAG_LABEL = {
  anh_trung_lap: t('Ảnh trùng với ảnh đã nộp trước đây'),
  khong_dau_thoi_gian: t('Không thấy dấu thời gian (Timemark)'),
  sai_ngay: t('Ngày trên ảnh khác ngày báo cáo'),
  ngoai_gio: t('Giờ trên ảnh nằm ngoài giờ nhận báo cáo'),
  chup_tre: t('Chụp trễ (sau giờ đổi ca, trong 15 phút cho phép)'),
  trung_ma_anh: t('Mã ảnh đã được dùng ở báo cáo khác'),
  khac_vi_tri: t('AI cho rằng chụp sai khu vực'),
};

export const WEEKDAYS = [
  ['1', t('T2')],
  ['2', t('T3')],
  ['3', t('T4')],
  ['4', t('T5')],
  ['5', t('T6')],
  ['6', t('T7')],
  ['0', t('CN')],
];

export const hhmm = (iso) =>
  iso ? new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }) : '';

export const dateVN = (ymd) => (ymd ? ymd.split('-').reverse().join('/') : '');

export const todayVN = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
