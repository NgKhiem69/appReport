// Tab "Lịch sử": các phiếu chốt ca của 1 ngày (ngày chọn ở thanh trên cùng)
import { dateVN } from '../../core/api.js';
import DayShifts from './DayShifts.jsx';
import { useCashMonth, weekday } from './MonthView.jsx';
import { t } from '../../core/lang/index.js';

export default function DayHistory({ branchId, date, onOpen }) {
  const { data, err } = useCashMonth(date.slice(0, 7), branchId);
  const day = data?.days.find((d) => d.date === date);
  if (err) return <div className="error">{err}</div>;
  if (!data) return <div className="muted">{t('Đang tải…')}</div>;
  return (
    <>
      <h2 className="section">{weekday(date)}, {dateVN(date)}</h2>
      {day ? <DayShifts day={day} onOpen={onOpen} /> : <div className="card muted">{t('Ngày này không có ca chốt nào.')}</div>}
    </>
  );
}
