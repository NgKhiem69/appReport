// Tab "Theo tháng": lịch cả tháng (giống lịch Windows), mỗi ngày 4 chấm = 4 ca (khớp / chờ / lệch / chưa gửi).
// Bấm 1 ngày → hiện các ca chốt của ngày đó; nút mở sang tab Lịch sử của ngày đó.
import { useEffect, useMemo, useState } from 'react';
import { api, dateVN, todayVN } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { money, signed } from './form/fmt.js';
import DayShifts from './DayShifts.jsx';
import { isOff, shiftTone } from './shift.js';
import CashExports from './CashExports.jsx';
import { t } from '../../core/lang/index.js';

export const WEEKDAY = [t('CN'), t('T2'), t('T3'), t('T4'), t('T5'), t('T6'), t('T7')];
export const weekday = (ymd) => WEEKDAY[new Date(ymd + 'T12:00:00+07:00').getDay()];
const pad = (n) => String(n).padStart(2, '0');
const ymOf = (y, m) => `${y}-${pad(m)}`; // m: 1..12
export const addMonths = (ym, n) => {
  const [y, m] = ym.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return ymOf(Math.floor(t / 12), (t % 12) + 1);
};
const short = (n) => (n >= 1e6 ? (Math.round(n / 1e5) / 10).toLocaleString('vi-VN') + t('tr') : n ? Math.round(n / 1000) + 'k' : '');

/** Tải dữ liệu 1 tháng (/api/cash/month) – bỏ kết quả cũ khi đổi tháng / chi nhánh liên tục */
export function useCashMonth(month, branchId) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    setData(null);
    setErr('');
    let alive = true;
    api(`/cash/month?month=${month}${branchId ? '&branch_id=' + branchId : ''}`)
      .then((d) => alive && setData(d))
      .catch((e) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, [month, branchId]);
  return { data, err };
}

/** Đủ các tuần của tháng × 7 ngày bắt đầu từ Chủ nhật, có cả ngày cuối tháng trước / đầu tháng sau (mờ) như lịch Windows */
function calendarDays(ym) {
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const start = new Date(first.getTime() - first.getUTCDay() * 86400000);
  const weeks = Math.ceil((first.getUTCDay() + new Date(Date.UTC(y, m, 0)).getUTCDate()) / 7);
  return Array.from({ length: weeks * 7 }, (_, i) => new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10));
}

export default function MonthView({ branchId, manager, admin, onOpen, onHistory }) {
  const today = todayVN();
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [picked, setPicked] = useState(today);
  const { data, err } = useCashMonth(month, branchId);

  const byDate = useMemo(() => new Map((data?.days || []).map((d) => [d.date, d])), [data]);
  const days = data?.days || [];
  const shifts = days.flatMap((d) => d.shifts);
  const due = shifts.filter((s) => s.status !== 'draft' || s.closed);
  const sent = shifts.filter((s) => s.status !== 'draft');
  const bad = sent.filter(isOff);
  const revenue = days.reduce((a, d) => a + d.cash_sales + d.transfer + d.delivery_app, 0);
  const diff = days.reduce((a, d) => a + d.cash_diff, 0);

  const go = (ym, day) => {
    if (ym > thisMonth) return;
    setMonth(ym);
    setPicked(day || (ym === thisMonth ? today : null));
  };
  const pick = (ymd) => {
    if (ymd > today) return;
    if (ymd.slice(0, 7) !== month) go(ymd.slice(0, 7), ymd);
    else setPicked(ymd);
  };
  const pickedDay = picked && byDate.get(picked);

  return (
    <>
      {err && <div className="error">{err}</div>}
      {data && (
        <div className="stats">
          <div className="card stat"><small>{t('Doanh thu tháng')}</small><b>{money(revenue)}</b></div>
          <div className="card stat"><small>{t('Ca đã gửi')}</small><b>{sent.length}/{due.length}</b></div>
          <div className="card stat"><small>{t('Ca lệch')}</small><b className={bad.length ? 'text-red' : 'text-green'}>{bad.length}</b></div>
          <div className="card stat"><small>{t('Tổng lệch két')}</small><b className={diff ? 'text-red' : 'text-green'}>{diff ? signed(diff) : t('Khớp')}</b></div>
        </div>
      )}

      <div className="month">
      <div className="card cal">
        <div className="cal-head">
          <h3 className="grow">{t('Tháng')} {month.split('-').reverse().join('/')}</h3>
          {month !== thisMonth && <button className="btn small" onClick={() => go(thisMonth)}>{t('Hôm nay')}</button>}
          <button className="icon-btn" aria-label={t('Tháng trước')} onClick={() => go(addMonths(month, -1))}><Icon name="chevron-left" /></button>
          <button className="icon-btn" aria-label={t('Tháng sau')} disabled={month >= thisMonth} onClick={() => go(addMonths(month, 1))}><Icon name="chevron-right" /></button>
        </div>
        <div className="cal-grid">
          {WEEKDAY.map((w) => <div key={w} className="cal-wd">{w}</div>)}
          {calendarDays(month).map((ymd) => {
            const d = byDate.get(ymd);
            const cls = ['cal-day'];
            if (ymd.slice(0, 7) !== month) cls.push('other');
            if (ymd > today) cls.push('future');
            if (ymd === today) cls.push('today');
            if (ymd === picked) cls.push('picked');
            if (d?.shifts.some((s) => shiftTone(s) === 'bad')) cls.push('has-bad');
            return (
              <button key={ymd} className={cls.join(' ')} disabled={ymd > today} onClick={() => pick(ymd)} title={dateVN(ymd)}>
                <span className="cal-num">{Number(ymd.slice(8))}</span>
                {d && ymd.slice(0, 7) === month && (
                  <>
                    <span className="cal-dots">{d.shifts.map((s) => <i key={s.code} className={'tone-' + shiftTone(s)} />)}</span>
                    <span className="cal-amt">{short(d.cash_sales + d.transfer + d.delivery_app)}</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
        <div className="cal-legend muted small">
          <span>{t('Mỗi chấm là 1 ca:')}</span>
          <span><i className="tone-ok" /> {t('Khớp')}</span>
          <span><i className="tone-wait" /> {t('Chờ xác nhận')}</span>
          <span><i className="tone-bad" /> {t('Lệch')}</span>
          <span><i className="tone-miss" /> {t('Bỏ lỡ')}</span>
        </div>
      </div>

      {picked && data && (
        <div className="cal-picked">
          <h2 className="section">{weekday(picked)}, {dateVN(picked)} <button className="link" onClick={() => onHistory(picked)}>{t('Mở trong Lịch sử')}</button></h2>
          {pickedDay ? <DayShifts day={pickedDay} onOpen={onOpen} /> : <div className="card muted">{t('Ngày này không có ca chốt nào.')}</div>}
        </div>
      )}
      </div>
      {manager && <CashExports admin={admin} branchId={branchId} />}
    </>
  );
}
