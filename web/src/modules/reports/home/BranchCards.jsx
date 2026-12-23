// Hôm nay ở từng chi nhánh: mỗi chi nhánh 1 thẻ, mỗi ca 1 cột, mỗi khung 1 ô màu. Bấm thẻ để xem chi tiết chi nhánh đó
import { Icon } from '../../../core/Icon.jsx';
import { t } from '../../../core/lang/index.js';
import { groupByShift } from '../../../core/shifts.js';
import { slotTitle, slotTone } from '../state.js';
import { Legend } from './DayBoard.jsx';

export default function BranchCards({ branches, sessions, onPick }) {
  return (
    <>
      <div className="bcards">
        {branches.map((b) => {
          const list = sessions.filter((s) => s.branch_id === b.id);
          const ok = list.filter((s) => slotTone(s)[0] === 'ok').length;
          return (
            <button key={b.id} type="button" className="card bcard" onClick={() => { onPick(b.id); window.scrollTo({ top: 0 }); }}>
              <span className="bcard-head"><b>{b.name}</b> <small>{t`${ok}/${list.length} khung đạt`}</small> <Icon name="chevron-right" /></span>
              {list.length > 0 && (
                <span className="bcard-shifts">
                  {groupByShift(list).map(({ name, list: slots }) => (
                    <span key={name}>
                      <small>{name || t('Khác')}</small>
                      <span className="bcard-dots">
                        {slots.map((s) => {
                          const [tone, label] = slotTone(s);
                          return <i key={s.id} className={'day-cell ' + tone} title={`${slotTitle(s)}: ${label}`} />;
                        })}
                      </span>
                    </span>
                  ))}
                </span>
              )}
              {!list.length && <span className="muted small">{t('Không có khung báo cáo nào.')}</span>}
            </button>
          );
        })}
      </div>
      <Legend />
    </>
  );
}
