// Danh sách trang của app: tên (short = tên ngắn trên thanh tab điện thoại), icon, ai được thấy. Menu trái, thanh tab và trang Tôi đều lấy từ đây
import { isManager, isAdmin } from '../App.jsx';
import { t } from '../lang/index.js';

export const PAGES = {
  '/': { label: t('Trang chủ'), icon: 'house' },
  '/gui-anh': { label: t('Gửi ảnh'), icon: 'camera', tab: '/gui-anh' },
  '/bao-cao': { label: t('Báo cáo ca'), icon: 'camera', tab: '/danh-sach', back: '/danh-sach' },
  '/danh-sach': { label: t('Báo cáo'), icon: 'clipboard-check' },
  '/duyet': { label: t('Báo cáo'), icon: 'check2-square', tab: '/danh-sach' },
  '/so-ton-kho': { label: t('Sổ tồn kho'), icon: 'box-seam', short: t('Tồn kho') },
  '/tai-khoan': { label: t('Tôi'), icon: 'person' },
  '/khung-bao-cao': { label: t('Khung & ảnh mẫu'), icon: 'images', tab: '/tai-khoan', back: '/tai-khoan', show: (u) => isManager(u) },
  '/nhan-vien': { label: t('Nhân viên'), icon: 'people', tab: '/tai-khoan', back: '/tai-khoan', show: (u) => isManager(u) },
  '/cham-cong': { label: t('Chấm công'), icon: 'clock-history', tab: '/tai-khoan', back: '/tai-khoan', show: (u) => isManager(u) },
  '/tai-chinh': { label: t('Tài chính'), icon: 'cash-coin', tab: '/tai-khoan', back: '/tai-khoan', show: (u) => isAdmin(u) },
  '/zalo': { label: t('Kết nối Zalo'), icon: 'chat-dots', tab: '/tai-khoan', back: '/tai-khoan', show: (u) => isManager(u) },
};

const pick = (paths) => (user) =>
  paths.map((to) => ({ to, ...PAGES[to] })).filter((p) => !p.show || p.show(user));

export const managePages = pick(['/tai-chinh', '/cham-cong', '/khung-bao-cao', '/nhan-vien', '/zalo']);

/** 5 nút của thanh tab; nút giữa là máy ảnh */
export const TABS = ['/', '/so-ton-kho', '/gui-anh', '/danh-sach', '/tai-khoan'];
export const tabOf = (path) => PAGES[path]?.tab || path;

/** Số đỏ trên từng nút menu, theo đường dẫn trang */
export function pageBadges(photos, { review = 0 }) {
  return {
    '/gui-anh': photos,
    '/danh-sach': review,
    '/duyet': review,
  };
}
