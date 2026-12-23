// Cả ngày hôm nay: mỗi ca một thẻ, mỗi nhóm một dòng, mỗi khung một ô màu theo trạng thái
import { Link } from 'react-router-dom';
import { hhmm } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import { SHIFTS, slotParts, slotTone } from '../state.js';
import { t, ts } from '../../../core/lang/index.js';

const MARK = { ok: 'check-lg', wait: 'hourglass-split', open: 'camera-fill', bad: 'x-lg' };
const LEGEND = [['ok', t('Đạt')], ['wait', t('Chờ duyệt')], ['open', t('Đang mở')], ['bad', t('Bỏ lỡ hoặc không đạt')], ['later', t('Chưa mở')]];

/** Gom danh sách khung thành: ca → nhóm → các khung */
function byShift(sessions, showBranch) {
  const shifts = SHIFTS.map(() => new Map());
  for (const s of sessions) {
    const { group, shift } = slotParts(s);
    const name = showBranch ? `${group} · ${s.branch_name}` : group;
    if (!shifts[shift].has(name)) shifts[shift].set(name, []);
    shifts[shift].get(name).push(s);
  }
  return shifts;
}

/** Chú thích màu dưới bảng */
export const Legend = () => (
  <div className="day-legend">
    {LEGEND.map(([tone, label]) => <span key={tone}><i className={'day-cell ' + tone} /> {label}</span>)}
  </div>
);

export default function DayBoard({ sessions, showBranch }) {
  const nowShift = Math.floor(Number(hhmm(new Date().toISOString()).slice(0, 2)) / 6);
  return (
    <>
      <div className="day-board">
        {byShift(sessions, showBranch).map((groups, i) =>
          groups.size ? (
            <section key={i} className={'card day-shift-card' + (i === nowShift ? ' now' : '')}>
              <h3>{t('Ca')} {SHIFTS[i]} {i === nowShift && <span className="badge now-tag">{t('Ca này')}</span>}</h3>
              {[...groups].map(([name, list]) => (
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
          ) : null,
        )}
      </div>
      <Legend />
    </>
  );
}
