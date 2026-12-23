// Nút máy ảnh: có 1 khung đang mở thì vào thẳng, nhiều khung thì cho chọn
import { Navigate, useOutletContext } from 'react-router-dom';
import { hhmm } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { useBranch } from '../../core/branch.js';
import BranchPicker from '../../core/BranchPicker.jsx';
import { needsPhotos, slotParts } from './state.js';
import OpenCard from './home/OpenCard.jsx';
import { t } from '../../core/lang/index.js';
import './home/home.css';

export default function SendPhotos() {
  const { data, err } = useOutletContext(); // Layout đã lọc theo chi nhánh đang chọn
  const branch = useBranch();
  if (!data) return err ? <div className="error">{err}</div> : <div className="muted">{t('Đang tải…')}</div>;
  const open = data.sessions.filter(needsPhotos);
  if (open.length === 1) return <Navigate to={'/bao-cao?s=' + open[0].code} replace />;

  const next = data.sessions.find((s) => s.state === 'chua_mo');
  if (!open.length) {
    return (
      <>
      <div className="branch-row"><BranchPicker branch={branch} /></div>
      <div className="card empty-page">
        <div className="empty-icon"><Icon name="camera" /></div>
        <b>{t('Chưa có khung nào đang mở')}</b>
        <div className="muted">
          {next ? t`${slotParts(next).group} mở lúc ${hhmm(next.opens_at)}, quay lại lúc đó để gửi ảnh.` : t('Hôm nay không còn khung nào nữa.')}
        </div>
      </div>
      </>
    );
  }
  const showBranch = new Set(open.map((s) => s.branch_id)).size > 1;
  return (
    <div className="home send-list">
      <BranchPicker branch={branch} />
      <h2 className="section">{t('Bạn gửi ảnh cho khung nào?')}</h2>
      {open.map((s) => <OpenCard key={s.id} s={s} compact showBranch={showBranch} />)}
    </div>
  );
}
