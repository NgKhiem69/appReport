// Cả ngày hôm nay: mỗi ca một thẻ, mỗi nhóm một dòng, mỗi khung một ô màu theo trạng thái
import { Link } from 'react-router-dom';
import { hhmm } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import { groupByShift } from '../../../core/shifts.js';
import { slotParts, slotTone } from '../state.js';
import { t, ts } from '../../../core/lang/index.js';

const MARK = { ok: 'check-lg', wait: 'hourglass-split', open: 'camera-fill', bad: 'x-lg' };
const LEGEND = [['ok', t('Đạt')], ['wait', t('Chờ duyệt')], ['open', t('Đang mở')], ['bad', t('Bỏ lỡ hoặc không đạt')], ['later', t('Chưa mở')]];

/** Gom khung của 1 ca theo nhóm (Pha chế, Phục vụ…) */
function byGroup(sessions, showBranch) {
  const groups = new Map();
  for (const s of sessions) {
    const { group } = slotParts(s);
    const name = showBranch ? `${group} · ${s.branch_name}` : group;
    groups.set(name, [...(groups.get(name) || []), s]);
  }
  return groups;
}

/** Chú thích màu dưới bảng */
export const Legend = () => (
  <div className="day-legend">
    {LEGEND.map(([tone, label]) => <span key={tone}><i className={'day-cell ' + tone} /> {label}</span>)}
  </div>
);

export default function DayBoard({ sessions, showBranch }) {
  return (
    <>
      <div className="day-board">
        {groupByShift(sessions).map(({ name: shift, now, list: slots }) => (
            <section key={shift} className={'card day-shift-card' + (now ? ' now' : '')}>
              <h3>{shift ? t`Ca ${shift}` : t('Khung giờ riêng')} {now && <span className="badge now-tag">{t('Ca này')}</span>}</h3>
              {[...byGroup(slots, showBranch)].map(([name, list]) => (
                <div key={name} className="day-row">
                  <span>{name}</span>
                  <div className="day-cells">
                    {list.map((s) => {
                      const [tone, label] = slotTone(s);
                      return (
                        <Link key={s.id} to={'/bao-cao?s=' + s.code} className={'day-cell ' + tone} title={`${ts(s.slot_name)}: ${label}`} aria-label={`${ts(s.slot_name)}: ${label}`}>
                          {MARK[tone] && <Icon name={MARK[tone]} />} {hhmm(s.opens_at)}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </section>
        ))}
      </div>
      <Legend />
    </>
  );
}
