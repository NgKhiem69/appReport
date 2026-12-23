// Quản lý: chuyển giữa danh sách báo cáo và hàng chờ duyệt
import { NavLink } from 'react-router-dom';
import { useAuth, isManager } from '../../core/App.jsx';
import { t } from '../../core/lang/index.js';

export default function ReportTabs() {
  const { user } = useAuth();
  if (!isManager(user)) return null;
  return (
    <div className="switch report-tabs">
      <NavLink to="/duyet">{t('Duyệt báo cáo')}</NavLink>
      <NavLink to="/danh-sach">{t('Theo ngày')}</NavLink>
    </div>
  );
}
