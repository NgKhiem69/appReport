// Trang Thu ngân: chọn chi nhánh / ngày / ca, form chốt ca, xin sửa, quản lý xác nhận; tab Theo tháng (lịch + file Excel tháng), Lịch sử theo ngày và Sổ đồ khô
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, todayVN } from '../../core/api.js';
import { useAuth, isManager, isAdmin } from '../../core/App.jsx';
import DayNav from '../../core/DayNav.jsx';
import ShiftClosing from './ShiftClosing.jsx';
import DayHistory from './DayHistory.jsx';
import MonthView from './MonthView.jsx';
import DryItems from './DryItems.jsx';
import { shiftLabel, shortShift } from './shift.js';
import { t } from '../../core/lang/index.js';
import '../stock/stock.css';
import './cash.css';

const TAB_LABELS = [['shift', t('Chốt ca'), ''], ['month', t('Tháng'), 'thang'], ['history', t('Lịch sử'), 'lich-su'], ['dry', t('Đồ khô'), 'do-kho']];

/** Chọn ca mặc định: đang mở → ca gần nhất đã qua → ca sắp tới */
function pickDefault(shifts) {
  return (
    shifts.find((s) => ['dang_mo', 'tre'].includes(s.state)) ||
    [...shifts].reverse().find((s) => s.state === 'het_gio') ||
    shifts[0]
  );
}

/**
 * Quản trị (không gắn chi nhánh): chọn chi nhánh để xem chốt ca / lịch sử / sổ đồ khô.
 * Nhân viên, quản lý chi nhánh: luôn là chi nhánh của mình.
 */
function useCashBranch(user) {
  const [branches, setBranches] = useState([]);
  // Quản trị luôn được chọn chi nhánh (kể cả khi tài khoản có gắn chi nhánh riêng)
  const pick = isAdmin(user);
  const [branchId, setBranchIdState] = useState((pick && Number(localStorage.getItem('cash_branch'))) || user.branch_id || '');
  useEffect(() => {
    if (!pick) return;
    api('/branches').then((d) => {
      setBranches(d.branches);
      setBranchIdState((cur) => (d.branches.some((x) => x.id === cur) ? cur : d.branches[0]?.id || ''));
    });
  }, [pick]);
  const setBranchId = (id) => {
    localStorage.setItem('cash_branch', id);
    setBranchIdState(id);
  };
  return { branches, branchId, setBranchId, canPick: pick };
}

export default function Cashier() {
  const { user } = useAuth();
  const manager = isManager(user);
  const [params, setParams] = useSearchParams();
  const TABS = { thang: 'month', 'lich-su': 'history', ...(manager ? { 'do-kho': 'dry' } : {}) };
  const histDate = /^\d{4}-\d{2}-\d{2}$/.test(params.get('d') || '') ? params.get('d') : todayVN();
  const tab = TABS[params.get('tab')] || 'shift';
  const [date, setDate] = useState(() => (/^\d{4}-\d{2}-\d{2}$/.test(params.get('d') || '') ? params.get('d') : todayVN()));
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const code = params.get('s');
  const { branches, branchId, setBranchId, canPick } = useCashBranch(user);
  const ready = !canPick || branchId;
  const repick = useRef(false);
  const [sent, setSent] = useState(0); // tăng sau mỗi lần lưu / gửi để tải lại nhãn các ca
  // Mở 1 phiếu (từ lịch / lịch sử): sang tab Chốt ca đúng ngày, đúng ca
  const openShift = (d, s) => {
    if (d !== date) setList(null);
    setDate(d);
    setParams({ s });
  };

  useEffect(() => {
    if (tab !== 'shift' || !ready) return;
    let alive = true; // đổi chi nhánh / ngày liên tục: bỏ kết quả cũ về muộn
    api('/cash?date=' + date + (canPick ? '&branch_id=' + branchId : ''))
      .then((d) => {
        if (!alive) return;
        setList(d.shifts);
        setErr('');
        // Chưa chọn ca, hoặc vừa đổi chi nhánh / ngày → chọn ca mặc định. Mở từ link thông báo (?s=) thì giữ đúng ca đó.
        const cur = new URLSearchParams(window.location.search).get('s');
        if (d.shifts.length && (!cur || repick.current)) setParams({ s: pickDefault(d.shifts).code }, { replace: true });
        repick.current = false;
      })
      .catch((e) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, [date, tab, branchId, sent]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="switch book-tabs">
        {TAB_LABELS.map(([k, label, param]) => (k !== 'dry' || manager) && (
          <button key={k} aria-pressed={tab === k} onClick={() => tab !== k && setParams(param ? { tab: param } : {})}>{label}</button>
        ))}
      </div>
      <div className="book-tools">
        {canPick && branches.length > 1 && (
          <select
            value={branchId}
            aria-label={t('Chi nhánh')}
            onChange={(e) => {
              repick.current = true;
              setList(null);
              setBranchId(Number(e.target.value));
              setParams(tab === 'shift' ? {} : { tab: params.get('tab'), ...(params.get('d') ? { d: params.get('d') } : {}) });
            }}
          >
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
        {tab === 'shift' && <DayNav value={date} onChange={(d) => { repick.current = true; setList(null); setDate(d); setParams({}); }} />}
        {tab === 'history' && <DayNav value={histDate} onChange={(d) => setParams({ tab: 'lich-su', d }, { replace: true })} />}
      </div>

      {!ready ? (
        <div className="muted">{t('Đang tải…')}</div>
      ) : tab === 'month' ? (
        <MonthView
          branchId={canPick ? branchId : null}
          manager={manager}
          admin={isAdmin(user)}
          onOpen={openShift}
          onHistory={(d) => setParams({ tab: 'lich-su', d })}
        />
      ) : tab === 'history' ? (
        <DayHistory
          branchId={canPick ? branchId : null}
          date={histDate}
          onOpen={openShift}
        />
      ) : tab === 'dry' ? (
        <DryItems key={branchId} branchId={branchId} />
      ) : (
        <>
          {err && <div className="error">{err}</div>}
          {!list ? (
            !err && <div className="muted">{t('Đang tải…')}</div>
          ) : !list.length ? (
            <div className="card muted">{t('Chưa có ca chốt nào.')}</div>
          ) : (
            <>
              <div className="shifts">
                {list.map((x) => {
                  const [label, color] = shiftLabel(x);
                  return (
                    <button key={x.code} className={'shift' + (x.code === code ? ' on' : '')} aria-pressed={x.code === code} onClick={() => setParams({ s: x.code })}>
                      <b>{shortShift(x.slot_name)}</b>
                      <small className={'c-' + color}>{label}</small>
                    </button>
                  );
                })}
              </div>
              {code && <ShiftClosing key={code} code={code} manager={manager} onSent={() => setSent((n) => n + 1)} onSession={(s) => { if (canPick && s.branch_id !== branchId) setBranchId(s.branch_id); setDate(s.date); }} />}
            </>
          )}
        </>
      )}
    </>
  );
}
