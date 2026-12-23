// Danh sách trang của app: tên, icon, ai được thấy. Menu trái, thanh tab và trang Sổ sách / Tôi đều lấy từ đây
import { isManager } from '../App.jsx';
import { bookOn } from '../books.js';
import { t } from '../lang/index.js';

const isCashier = (u) => isManager(u) || u.roles.includes('cashier');
const isBar = (u) => isManager(u) || u.roles.includes('barista');

export const PAGES = {
  '/': { label: t('Trang chủ'), icon: 'house' },
  '/gui-anh': { label: t('Gửi ảnh'), icon: 'camera', tab: '/gui-anh' },
  '/bao-cao': { label: t('Báo cáo ca'), icon: 'camera', tab: '/danh-sach', back: '/danh-sach' },
  '/danh-sach': { label: t('Báo cáo'), icon: 'clipboard-check' },
  '/duyet': { label: t('Báo cáo'), icon: 'check2-square', tab: '/danh-sach' },
  '/so-sach': { label: t('Sổ sách'), icon: 'journal-bookmark' },
  '/so-ton-bar': { label: t('Sổ tồn bar'), icon: 'cup-straw', hint: t('Nguyên liệu pha chế'), tab: '/so-sach', back: '/so-sach', book: 'bar', show: isBar },
  '/so-ton-quay': { label: t('Sổ tồn quầy'), icon: 'receipt', hint: t('Đồ bán và đồ dùng ở quầy'), tab: '/so-sach', back: '/so-sach', book: 'quay' },
  '/thu-ngan': { label: t('Thu ngân'), icon: 'cash-coin', hint: t('Chốt ca, đếm tiền, xem theo tháng'), tab: '/so-sach', back: '/so-sach', book: 'cash', show: isCashier },
  '/tai-khoan': { label: t('Tôi'), icon: 'person' },
  '/khung-bao-cao': { label: t('Khung & ảnh mẫu'), icon: 'images', tab: '/tai-khoan', back: '/tai-khoan', show: (u) => isManager(u) },
  '/nhan-vien': { label: t('Nhân viên'), icon: 'people', tab: '/tai-khoan', back: '/tai-khoan', show: (u) => isManager(u) },
  '/zalo': { label: t('Kết nối Zalo'), icon: 'chat-dots', tab: '/tai-khoan', back: '/tai-khoan', show: (u) => isManager(u) },
  '/tro-ly-ai': { label: t('Trợ lý AI'), icon: 'robot', tab: '/tai-khoan', back: '/tai-khoan', show: (u) => isManager(u) },
};

const pick = (paths) => (user) =>
  paths.map((to) => ({ to, ...PAGES[to] })).filter((p) => !p.show || p.show(user));

const books = pick(['/so-ton-bar', '/so-ton-quay', '/thu-ngan']);
/** Các sổ người này được vào và chi nhánh đang dùng. branch = chi nhánh quản trị đang chọn, '' = mọi chi nhánh */
export const bookPages = (user, branch) => books(user).filter((p) => bookOn(user, p.book, branch || undefined));
export const managePages = pick(['/khung-bao-cao', '/nhan-vien', '/zalo', '/tro-ly-ai']);

/** 5 nút của thanh tab; nút giữa là máy ảnh. Không còn sổ nào thì nút Sổ sách ẩn đi */
export const TABS = ['/', '/so-sach', '/gui-anh', '/danh-sach', '/tai-khoan'];
export const tabOf = (path) => PAGES[path]?.tab || path;

/** Số đỏ trên từng nút menu, theo đường dẫn trang. Sổ sách và Tôi cộng số của các trang con */
export function pageBadges(photos, { review = 0, cash = 0, bar = 0, quay = 0, question = 0 }) {
  return {
    '/gui-anh': photos,
    '/danh-sach': review,
    '/duyet': review,
    '/so-sach': cash + bar + quay,
    '/so-ton-bar': bar,
    '/so-ton-quay': quay,
    '/thu-ngan': cash,
    '/tai-khoan': question,
    '/tro-ly-ai': question,
  };
}
