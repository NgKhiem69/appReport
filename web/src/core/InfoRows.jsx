// Danh sách thông tin có icon (hồ sơ nhân viên, trang Tôi). rows: [[icon, nhãn, giá trị]]
import { Icon } from './Icon.jsx';
import { t } from './lang/index.js';

export default function InfoRows({ rows }) {
  return (
    <div className="card info-rows">
      {rows.map(([icon, label, value]) => (
        <div key={label}>
          <Icon name={icon} />
          <span className="grow"><small>{label}</small>{value || <span className="muted">{t('Chưa có')}</span>}</span>
        </div>
      ))}
    </div>
  );
}
