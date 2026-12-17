// Gọi API (tự gắn token đăng nhập), định dạng ngày giờ theo giờ Việt Nam, nhãn cờ cảnh báo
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
    throw new Error(data.error || 'Phiên đăng nhập hết hạn');
  }
  if (!res.ok) throw new Error(data.error || 'Lỗi ' + res.status);
  return data;
}

export const ROLE_LABEL = {
  admin: 'Quản trị',
  manager: 'Quản lý',
  barista: 'Pha chế',
  server: 'Phục vụ',
  cashier: 'Thu ngân',
};
export const STAFF_ROLES = ['barista', 'server', 'cashier'];

export const STATE_LABEL = {
  chua_mo: 'Chưa mở',
  dang_mo: 'Đang mở',
  tre: 'Đang trễ',
  het_gio: 'Hết giờ',
};

export const SUB_LABEL = {
  none: 'Chưa nộp',
  draft: 'Đang làm',
  pending: 'Chờ duyệt',
  approved: 'Đạt',
  rejected: 'Không đạt',
};

export const FLAG_LABEL = {
  anh_trung_lap: 'Ảnh trùng với ảnh đã nộp trước đây',
  khong_dau_thoi_gian: 'Không thấy dấu thời gian (Timemark)',
  sai_ngay: 'Ngày trên ảnh khác ngày báo cáo',
  ngoai_gio: 'Giờ trên ảnh nằm ngoài giờ nhận báo cáo',
  chup_tre: 'Chụp trễ (sau giờ đổi ca, trong 15 phút cho phép)',
  trung_ma_anh: 'Mã ảnh đã được dùng ở báo cáo khác',
  khac_vi_tri: 'AI cho rằng chụp sai khu vực',
};

export const WEEKDAYS = [
  ['1', 'T2'],
  ['2', 'T3'],
  ['3', 'T4'],
  ['4', 'T5'],
  ['5', 'T6'],
  ['6', 'T7'],
  ['0', 'CN'],
];

export const hhmm = (iso) =>
  iso ? new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }) : '';

export const dateVN = (ymd) => (ymd ? ymd.split('-').reverse().join('/') : '');

export const todayVN = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
