// Thẻ hiện khi mở một sổ đang tắt ở chi nhánh này
import { Link } from 'react-router-dom';
import { useAuth, isAdmin } from '../../core/App.jsx';
import { t } from '../../core/lang/index.js';

export default function BookOff() {
  const { user } = useAuth();
  return (
    <div className="card book-off">
      <p>{t('Sổ này đang tắt ở chi nhánh này. Dữ liệu đã ghi vẫn được giữ.')}</p>
      {isAdmin(user) && <Link className="btn" to="/nhan-vien">{t('Mở phần Chi nhánh để bật lại')}</Link>}
    </div>
  );
}
