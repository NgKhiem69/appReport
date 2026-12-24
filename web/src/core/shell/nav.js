// Hai giao diện, tự chọn theo vai trò: NHÂN VIÊN (chụp báo cáo, sổ bánh, sổ tủ lạnh) và QUẢN LÝ (quản trị viên, quản lý).
// Thêm hoặc bớt trang trên menu chỉ cần sửa file này: thanh dưới của nhân viên và menu của quản lý đều đọc từ đây
import { isManager, isAdmin } from '../App.jsx';
import { t } from '../lang/index.js';

const STAFF_PAGES = {
  '/': { label: t('Chụp báo cáo'), icon: 'camera' },
  '/bao-cao': { label: t('Báo cáo ca'), icon: 'camera', tab: '/' },
  '/danh-sach': { label: t('Báo cáo các ngày'), icon: 'clipboard-check', tab: '/' },
  '/so-banh': { label: t('Sổ bánh'), icon: 'basket' },
  '/so-tu-lanh': { label: t('Sổ tủ lạnh'), icon: 'snow', short: t('Tủ lạnh') },
  '/tai-khoan': { label: t('Tôi'), icon: 'person' },
};

const MANAGE_PAGES = {
  '/': { label: t('Tổng quan'), icon: 'grid' },
  '/danh-sach': { label: t('Báo cáo ảnh'), icon: 'clipboard-check' },
  '/duyet': { label: t('Báo cáo ảnh'), icon: 'clipboard-check', tab: '/danh-sach' },
  '/bao-cao': { label: t('Báo cáo ca'), icon: 'camera', tab: '/danh-sach', child: true },
  '/banh-tu-lanh': { label: t('Bánh và tủ lạnh'), icon: 'basket', hint: t('Nhân viên ghi mỗi ngày, quản lý xem và sửa ở đây.') },
  '/thu-chi': { label: t('Thu chi và bán hàng'), icon: 'receipt', hint: t('Mỗi lần bán hàng, thu tiền hay chi tiền là một dòng ở đây.') },
  '/quy': { label: t('Quỹ và công nợ'), icon: 'wallet2', hint: t('Tiền đang nằm ở đâu, và ai còn nợ ai.') },
  '/tai-chinh': { label: t('Lãi lỗ'), icon: 'bar-chart', hint: t('Lãi tính từ bán hàng, giá vốn món, chi phí và giờ công.') },
  '/so-ton-kho': { label: t('Kho nguyên liệu'), icon: 'box-seam', hint: t('Nhập hàng, hủy hàng và kiểm kê. Bán món thì kho tự trừ.') },
  '/mon': { label: t('Món và giá vốn'), icon: 'cup-hot', hint: t('Ghi công thức để web tính giá vốn và tự trừ kho khi bán.') },
  '/cham-cong': { label: t('Chấm công'), icon: 'clock' },
  '/nhan-vien': { label: t('Nhân viên'), icon: 'people' },
  '/khung-bao-cao': { label: t('Khung & ảnh mẫu'), icon: 'images' },
  '/zalo': { label: t('Kết nối Zalo'), icon: 'chat-dots' },
  '/tai-khoan': { label: t('Tôi'), icon: 'person' },
};

const pagesOf = (user) => (isManager(user) ? MANAGE_PAGES : STAFF_PAGES);
const STAFF_TABS = ['/', '/so-banh', '/so-tu-lanh', '/tai-khoan'];

/** Menu: [[tên nhóm, đường dẫn các trang]]. Quản lý không có nhóm Tài chính */
const groupsOf = (user) => {
  if (!isManager(user)) return [['', STAFF_TABS.slice(0, 3)]];
  return [
    ['', ['/', '/danh-sach', '/banh-tu-lanh']],
    ...(isAdmin(user) ? [[t('Tài chính'), ['/thu-chi', '/quy', '/tai-chinh']]] : []),
    [t('Kho và món'), ['/so-ton-kho', '/mon']],
    [t('Nhân sự'), ['/cham-cong', '/nhan-vien']],
    [t('Cài đặt'), ['/khung-bao-cao', '/zalo']],
  ];
};

/** Các nút của thanh dưới trên điện thoại, chỉ nhân viên có. Quản lý dùng nút 3 gạch */
export const tabPages = () => STAFF_TABS.map((to) => ({ to, ...STAFF_PAGES[to] }));
export const menuGroups = (user) => groupsOf(user).map(([title, paths]) => ({ title, pages: paths.map((to) => ({ to, ...pagesOf(user)[to] })) }));

/** Thông tin trang đang mở: { label, icon, hint, tab: mục sáng trên menu, back: trang cha (nếu là trang con) } */
export function pageAt(user, path) {
  const page = pagesOf(user)[path];
  const back = isManager(user) ? page?.child && page.tab : page?.tab;
  return { ...page, tab: page?.tab || path, back: back || '' };
}

/** Số đỏ trên từng nút menu, theo đường dẫn trang */
export const pageBadges = (user, photos, { review = 0 }) => (isManager(user) ? { '/danh-sach': review, '/duyet': review } : { '/': photos });
