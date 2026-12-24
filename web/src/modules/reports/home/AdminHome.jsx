// Tổng quan của quản trị và quản lý: tiền theo kỳ (chỉ quản trị), rồi báo cáo ảnh hôm nay. Quản trị chọn được mọi chi nhánh hoặc 1 chi nhánh
import { Link } from 'react-router-dom';
import { dateVN } from '../../../core/api.js';
import { useAuth, isAdmin } from '../../../core/App.jsx';
import { useLoad } from '../../../core/book.jsx';
import { Icon } from '../../../core/Icon.jsx';
import { useBranch } from '../../../core/branch.js';
import BranchPicker from '../../../core/BranchPicker.jsx';
import { t } from '../../../core/lang/index.js';
import { slotTone } from '../state.js';
import BranchCards from './BranchCards.jsx';
import DayBoard from './DayBoard.jsx';
import MoneyToday, { Alerts } from './MoneyToday.jsx';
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

const QUICK = [
  ['/thu-chi', 'sale', 'plus-lg', t('Bán hàng')],
  ['/thu-chi', 'expense', 'dash-lg', t('Chi phí')],
  ['/so-ton-kho', 'buy', 'truck', t('Nhập hàng')],
];

/** Quản lý không xem tiền: chỉ nhắc nguyên liệu sắp hết, sắp hết hạn */
function StockAlerts({ branchId }) {
  const { data } = useLoad(branchId ? '/stock?branch_id=' + branchId : null);
  return data && <Alerts alerts={data.alerts} />;
}

export default function AdminHome({ data, err }) {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const branch = useBranch();
  const today = data.sessions.filter((s) => s.date === data.date); // Layout đã lọc theo chi nhánh đang chọn
  const showBranch = !branch.id && branch.branches.length > 1;
  const viewing = branch.id ? branch.branches.filter((b) => b.id === branch.id) : branch.branches;

  return (
    <div className="home">
      {err && <div className="error">{err}</div>}
      <div className="home-tools">
        <BranchPicker branch={branch} />
        {/* Đang xem mọi chi nhánh thì ẩn nút ghi nhanh, để không ghi nhầm chi nhánh */}
        {admin && !showBranch && QUICK.map(([to, open, icon, label], i) => <Link key={open} to={to} state={{ open }} className={'btn ' + (i ? 'on-page' : 'primary')}><Icon name={icon} /> {label}</Link>)}
      </div>
      {admin && <MoneyToday branches={viewing} />}

      <h2 className="section">{t('Báo cáo ảnh hôm nay')} <small>{dateVN(data.date)}</small></h2>
      <Stats sessions={today} />
      {showBranch ? <BranchCards branches={branch.branches} sessions={today} onPick={branch.pick} />
        : today.length ? <DayBoard sessions={today} />
        : <div className="card muted">{t('Không có khung báo cáo nào.')}</div>}
      {!admin && <StockAlerts branchId={branch.id} />}
    </div>
  );
}
