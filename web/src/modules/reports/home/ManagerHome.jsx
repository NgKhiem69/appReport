// Tổng quan của quản lý: báo cáo ảnh hôm nay của chi nhánh mình và nguyên liệu cần để ý. Quản lý không xem tiền
import { Link } from 'react-router-dom';
import { dateVN } from '../../../core/api.js';
import { useAuth } from '../../../core/App.jsx';
import { Icon } from '../../../core/Icon.jsx';
import { useLoad } from '../../../core/book.jsx';
import { t, ts } from '../../../core/lang/index.js';
import { slotTone } from '../state.js';
import DayBoard from './DayBoard.jsx';
import './admin.css';

function Stats({ sessions }) {
  const count = (tone) => sessions.filter((s) => slotTone(s)[0] === tone).length;
  return (
    <div className="stats admin-stats">
      <div className="card stat"><small>{t('Đạt')}</small><b className="text-green">{count('ok')}<em>/{sessions.length}</em></b></div>
      <div className="card stat"><small>{t('Chờ duyệt')}</small><b>{count('wait')}</b></div>
      <div className="card stat"><small>{t('Đang mở')}</small><b>{count('open')}</b></div>
      <div className="card stat"><small>{t('Bỏ lỡ, không đạt')}</small><b className={count('bad') ? 'text-red' : ''}>{count('bad')}</b></div>
    </div>
  );
}

/** Nguyên liệu sắp hết, sắp hết hạn */
function StockAlerts({ branchId }) {
  const { data } = useLoad(branchId ? '/stock?branch_id=' + branchId : null);
  if (!data?.alerts.length) return null;
  return (
    <>
      <h2 className="section">{t('Cần để ý')}</h2>
      <div className="card rows alert-rows">
        {data.alerts.map((a) => (
          <Link key={a.key} to="/so-ton-kho">
            <Icon name="exclamation-circle" /><span className="grow"><b>{ts(a.title)}</b><small>{a.body}</small></span><Icon name="chevron-right" />
          </Link>
        ))}
      </div>
    </>
  );
}

export default function ManagerHome({ data, err }) {
  const { user } = useAuth();
  const today = data.sessions.filter((s) => s.date === data.date);
  return (
    <div className="home">
      {err && <div className="error">{err}</div>}
      <h2 className="section">{t('Báo cáo ảnh hôm nay')} <small>{dateVN(data.date)}</small></h2>
      <Stats sessions={today} />
      {today.length ? <DayBoard sessions={today} /> : <div className="card muted">{t('Không có khung báo cáo nào.')}</div>}
      <StockAlerts branchId={user.branch_id} />
    </div>
  );
}
