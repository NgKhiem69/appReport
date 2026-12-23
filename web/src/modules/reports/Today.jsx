// Trang chủ của nhân viên và quản lý (quản trị xem home/AdminHome.jsx): khung đang mở cần gửi ảnh, khung sắp tới, bảng cả ngày
import { Link, useOutletContext } from 'react-router-dom';
import { ROLE_LABEL, dateVN, hhmm } from '../../core/api.js';
import { useAuth, isAdmin, isManager } from '../../core/App.jsx';
import { Icon } from '../../core/Icon.jsx';
import { needsPhotos, slotParts } from './state.js';
import OpenCard from './home/OpenCard.jsx';
import DayBoard from './home/DayBoard.jsx';
import AdminHome from './home/AdminHome.jsx';
import { t } from '../../core/lang/index.js';
import './home/home.css';

export default function Today() {
  const { user } = useAuth();
  const { data, err } = useOutletContext(); // Layout tải và tự làm mới danh sách này
  if (!data) return err ? <div className="error">{err}</div> : <div className="muted">{t('Đang tải…')}</div>;

  if (isAdmin(user)) return <AdminHome data={data} err={err} />;

  const list = data.sessions;
  const showBranch = new Set(list.map((s) => s.branch_id)).size > 1;
  const open = list.filter(needsPhotos);
  const next = list.filter((s) => s.state === 'chua_mo');
  const waiting = list.filter((s) => s.sub_status === 'pending').length;

  return (
    <div className="home">
      {err && <div className="error">{err}</div>}
      <div className="home-top">
        <section>
          <h2 className="section">{t('Đang mở')} <small>{open.length ? t`${open.length} việc cần làm` : ''}</small></h2>
          {open.map((s) => <OpenCard key={s.id} s={s} compact={open.length > 1} showBranch={showBranch} />)}
          {!open.length && (
            <div className="card home-empty">
              <Icon name="check2-circle" />
              <div>
                <b>{t('Không có khung nào đang chờ ảnh')}</b>
                <div className="muted">{next[0] ? t`Khung kế tiếp mở lúc ${hhmm(next[0].opens_at)}.` : t('Hôm nay không còn khung nào nữa.')}</div>
              </div>
            </div>
          )}
          {isManager(user) && waiting > 0 && (
            <Link to="/duyet" className="card home-review">
              <Icon name="check2-square" /> <span className="grow"><b>{t`${waiting} báo cáo chờ bạn duyệt`}</b></span> <Icon name="chevron-right" />
            </Link>
          )}
        </section>
        <section>
          <h2 className="section">{t('Tiếp theo')} <small>{dateVN(data.date)}</small></h2>
          <div className="card home-next">
            {next.slice(0, 4).map((s) => {
              const { group, moment } = slotParts(s);
              return (
                <Link key={s.id} to={'/bao-cao?s=' + s.code}>
                  <time>{hhmm(s.opens_at)}</time>
                  <span className="grow"><b>{group}</b>{moment && <small>{moment}</small>}</span>
                  <small>{showBranch ? s.branch_name : group !== ROLE_LABEL[s.role] ? ROLE_LABEL[s.role] : ''}</small>
                </Link>
              );
            })}
            {!next.length && <div className="muted">{t('Hết khung hôm nay.')}</div>}
          </div>
        </section>
      </div>
      <h2 className="section">{t('Cả ngày hôm nay')}</h2>
      {list.length ? <DayBoard sessions={list.filter((s) => s.date === data.date)} showBranch={showBranch} /> : <div className="card muted">{t('Không có khung báo cáo nào.')}</div>}
    </div>
  );
}
