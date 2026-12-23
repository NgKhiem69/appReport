// Tên hiển thị của các loại thu chi, kênh bán
import { t, ts } from '../../core/lang/index.js';

export const CHANNELS = [['tai_cho', t('Tại chỗ')], ['mang_di', t('Mang đi')], ['giao_hang', t('Giao hàng')]];
export const CHANNEL_LABEL = Object.fromEntries(CHANNELS);

/** [tên, icon, dấu tiền] */
export const KIND = {
  sale: [t('Bán hàng'), 'cup-hot', 1],
  income: [t('Thu khác'), 'plus-circle', 1],
  expense: [t('Chi phí'), 'receipt', -1],
  purchase: [t('Nhập hàng'), 'truck', -1],
  payroll: [t('Lương'), 'people', -1],
  debt_in: [t('Thu nợ'), 'arrow-down-circle', 1],
  debt_out: [t('Trả nợ'), 'arrow-up-circle', -1],
  transfer: [t('Chuyển quỹ'), 'arrow-left-right', 0],
};

// Lưu bằng tiếng Việt, hiện ra thì dịch (catLabel)
export const EXPENSES = ['Mặt bằng', 'Điện, nước, internet', 'Bao bì', 'Quảng cáo', 'Sửa chữa thiết bị', 'Phí app giao hàng', 'Khác'];
export const INCOMES = ['Bán phế liệu', 'Nhà cung cấp hoàn tiền', 'Khác'];
export const catLabel = (c) => ts(c);
