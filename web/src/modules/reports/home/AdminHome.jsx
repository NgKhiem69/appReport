// Trang chủ của quản trị: chọn mọi chi nhánh hoặc 1 chi nhánh, xem tình hình hôm nay
import { dateVN } from '../../../core/api.js';
import { useBranch } from '../../../core/branch.js';
import BranchPicker from '../../../core/BranchPicker.jsx';
import { t } from '../../../core/lang/index.js';
import { slotTone } from '../state.js';
import BranchCards from './BranchCards.jsx';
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

export default function AdminHome({ data, err }) {
  const branch = useBranch();
  const today = data.sessions.filter((s) => s.date === data.date); // Layout đã lọc theo chi nhánh đang chọn
  const showBranch = !branch.id && branch.branches.length > 1;

  return (
    <div className="home">
      {err && <div className="error">{err}</div>}
      <BranchPicker branch={branch} />
      <Stats sessions={today} />
      <h2 className="section">{showBranch ? t('Hôm nay ở từng chi nhánh') : t('Cả ngày hôm nay')} <small>{dateVN(data.date)}</small></h2>
      {showBranch ? <BranchCards branches={branch.branches} sessions={today} onPick={branch.pick} />
        : today.length ? <DayBoard sessions={today} />
        : <div className="card muted">{t('Không có khung báo cáo nào.')}</div>}
    </div>
  );
}
