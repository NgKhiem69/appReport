// Số tiền và phép tính két của phiếu chốt ca
import { t } from '../../../core/lang/index.js';
export const money = (n) => (n === null || n === undefined || n === '' ? '–' : Number(n).toLocaleString('vi-VN'));
export const digits = (v) => String(v ?? '').replace(/[^\d-]/g, '');
export const toNum = (v) => (v === '' || v === '-' || v == null ? null : Number(v));
export const sum = (...xs) => xs.reduce((a, b) => a + (toNum(b) || 0), 0);
export const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + money(Math.abs(n));

/** Két phải có = đầu ca + tiền mặt bán được + thu khác − chi − nộp. diff = đếm thực tế − phải có (null nếu chưa đủ số) */
export function cashCheck(m) {
  const v = (k) => toNum(m[k]);
  const ready = v('opening_cash') != null && v('cash_sales') != null;
  const expected = ready ? v('opening_cash') + v('cash_sales') + (v('other_income') || 0) - (v('expenses') || 0) - (v('cash_moved') || 0) : null;
  const counted = v('closing_cash');
  return { expected, counted, diff: expected != null && counted != null ? counted - expected : null };
}

/** Các ô tiền theo bước nhập. k = tên cột trong dữ liệu, count = ô đếm số bill */
export const STEPS = [
  {
    key: 'opening',
    title: t('Két đầu ca'),
    fields: [{ k: 'opening_cash', label: t('Tiền đầu ca'), help: t('Tiền có sẵn trong két lúc nhận ca') }],
  },
  {
    key: 'sales',
    title: t('Doanh thu trong ca'),
    fields: [
      { k: 'cash_sales', label: t('Tiền mặt'), help: t('Nằm trong két') },
      { k: 'transfer', label: t('Chuyển khoản'), help: t('Không nằm trong két') },
      { k: 'delivery_app', label: t('App giao hàng'), help: t('Grab, ShopeeFood, không nằm trong két'), optional: true },
    ],
  },
  {
    key: 'other',
    title: t('Thu, chi khác'),
    fields: [
      { k: 'other_income', label: t('Thu khác'), help: t('Tiền mặt thu ngoài bán hàng') },
      { k: 'expenses', label: t('Chi trong ca'), help: t('Lấy tiền két ra chi, nhớ ghi lý do') },
      { k: 'cash_moved', label: t('Nộp hoặc rút két'), help: t('Tiền nộp cho quản lý hoặc rút ra') },
      { k: 'discount_bills', label: t('Số bill giảm giá'), count: true },
      { k: 'discount_amount', label: t('Tổng tiền giảm giá') },
    ],
  },
  {
    key: 'count',
    title: t('Đếm két cuối ca'),
    fields: [{ k: 'closing_cash', label: t('Tiền đếm thực tế'), help: t('Tiền thật để lại trong két') }],
  },
];
