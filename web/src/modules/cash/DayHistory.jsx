// Tab "Lịch sử": chọn 1 ngày (hoặc Hôm trước / Hôm sau / Hôm nay) → các ca chốt của ngày đó
import { dateVN, todayVN } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import DateInput from '../../core/DateInput.jsx';
import DayShifts from './DayShifts.jsx';
import { useCashMonth, weekday } from './MonthView.jsx';

const shift = (ymd, n) => new Date(new Date(ymd + 'T12:00:00Z').getTime() + n * 86400000).toISOString().slice(0, 10);

export default function DayHistory({ branchId, date, onDate, onOpen }) {
  const today = todayVN();
  const { data, err } = useCashMonth(date.slice(0, 7), branchId);
  const day = data?.days.find((d) => d.date === date);
  return (
    <>
      <div className="toolbar day-nav">
        <button className="btn ghost small" onClick={() => onDate(shift(date, -1))}><Icon name="chevron-left" /> Hôm trước</button>
        <DateInput value={date} max={today} onChange={(e) => e.target.value && onDate(e.target.value)} />
        <button className="btn ghost small" disabled={date >= today} onClick={() => onDate(shift(date, 1))}>Hôm sau <Icon name="chevron-right" /></button>
        {date !== today && <button className="btn ghost small" onClick={() => onDate(today)}>Hôm nay</button>}
      </div>
      <h3 className="day-title">{weekday(date)} {dateVN(date)}</h3>
      {err && <div className="error">{err}</div>}
      {!data ? (
        !err && <div className="muted">Đang tải…</div>
      ) : day ? (
        <DayShifts day={day} onOpen={onOpen} />
      ) : (
        <div className="card muted">Ngày này không có ca chốt nào.</div>
      )}
    </>
  );
}
