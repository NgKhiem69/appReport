// Ô chọn ngày luôn hiển thị DD/MM/YYYY (ô <input type="date"> gốc đổi định dạng theo ngôn ngữ trình duyệt)
import { dateVN } from './api.js';
import { Icon } from './Icon.jsx';
import { t } from './lang/index.js';

export default function DateInput({ value, onChange, className = '', ...rest }) {
  return (
    <label className={('date-input ' + className).trim()}>
      <span className={value ? '' : 'muted'}>{value ? dateVN(value) : 'dd/mm/yyyy'}</span>
      <Icon name="calendar3" />
      <input
        type="date"
        value={value}
        onChange={onChange}
        onClick={(e) => e.currentTarget.showPicker?.()}
        aria-label={rest['aria-label'] || t('Chọn ngày')}
        {...rest}
      />
    </label>
  );
}
