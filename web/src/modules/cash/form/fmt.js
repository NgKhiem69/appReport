// Định dạng số cho form chốt ca
export const money = (n) => (n === null || n === undefined || n === '' ? '–' : Number(n).toLocaleString('vi-VN'));
export const digits = (v) => String(v ?? '').replace(/[^\d-]/g, '');
export const toNum = (v) => (v === '' || v === '-' || v == null ? null : Number(v));
export const sum = (...xs) => xs.reduce((a, b) => a + (toNum(b) || 0), 0);

// Nhóm ô tiền theo bước nhập
export const STEPS = [
  {
    key: 'opening',
    title: 'Két đầu ca',
    hint: 'Tiền có sẵn trong két lúc nhận ca',
    fields: [['opening_cash', 'Tiền đầu ca', 'cash-stack']],
  },
  {
    key: 'sales',
    title: 'Doanh thu trong ca',
    hint: 'Xem trên máy bán hàng / phiếu tổng kết ca',
    fields: [
      ['cash_sales', 'Tiền mặt bán được', 'cash', 'Khách trả tiền mặt – tiền này nằm trong két'],
      ['transfer', 'Chuyển khoản', 'bank', 'QR / chuyển khoản – không nằm trong két'],
      ['delivery_app', 'App giao hàng', 'bicycle', 'Grab, ShopeeFood… – không nằm trong két', false, true],
    ],
  },
  {
    key: 'other',
    title: 'Thu / chi khác',
    hint: 'Bỏ trống nếu không có',
    fields: [
      ['other_income', 'Thu khác', 'plus-circle', 'Tiền mặt thu thêm ngoài bán hàng'],
      ['expenses', 'Chi trong ca', 'dash-circle', 'Lấy tiền két ra chi – ghi lý do ở ghi chú'],
      ['cash_moved', 'Nộp / rút ra khỏi két', 'box-arrow-up-right', 'Tiền nộp cho quản lý hoặc rút ra khỏi két'],
      ['discount_bills', 'Giảm giá – số bill', 'receipt', null, true],
      ['discount_amount', 'Giảm giá – số tiền giảm', 'tag'],
    ],
  },
  {
    key: 'count',
    title: 'Đếm két cuối ca',
    hint: 'Đếm tiền thật để lại trong két',
    fields: [['closing_cash', 'Tiền đếm thực tế', 'safe']],
  },
];
