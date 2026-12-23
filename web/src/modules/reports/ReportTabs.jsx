// Quản lý: chuyển giữa danh sách báo cáo và hàng chờ duyệt
import { NavLink, useOutletContext } from 'react-router-dom';
import { useAuth, isManager } from '../../core/App.jsx';
import { t } from '../../core/lang/index.js';

export default function ReportTabs() {
  const { user } = useAuth();
  const { badges } = useOutletContext();
  if (!isManager(user)) return null;
  return (
    <div className="switch report-tabs">
      <NavLink to="/duyet"><span>{t('Duyệt báo cáo')}{badges['/duyet'] > 0 && <i className="count">{badges['/duyet']}</i>}</span></NavLink>
      <NavLink to="/danh-sach">{t('Theo ngày')}</NavLink>
    </div>
  );
}
