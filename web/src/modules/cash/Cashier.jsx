// Trang Thu ngân: chọn chi nhánh / ngày / ca, form chốt ca, xin sửa, quản lý xác nhận; tab Theo tháng (lịch + file Excel tháng), Lịch sử theo ngày và Sổ đồ khô
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, dateVN, hhmm, todayVN } from '../../core/api.js';
import { useAuth, isManager, isAdmin } from '../../core/App.jsx';
import { Icon, ERR, Msg } from '../../core/Icon.jsx';
import ClosingForm from './ClosingForm.jsx';
import DayHistory from './DayHistory.jsx';
import MonthView from './MonthView.jsx';
import DryItems from '../manage/slots/DryItems.jsx';
import { AskEdit, ReviewRequests } from '../stock/EditRequest.jsx';
import { MISMATCH, mismatchLabel } from './form/IssuesBox.jsx';
import './cash.css';
import DateInput from '../../core/DateInput.jsx';

const shiftName = (n) => n;
const STATUS = {
  draft: ['Chưa gửi', 'gray'],
  submitted: ['Đã gửi', 'yellow'],
  confirmed: ['Đã xác nhận', 'green'],
};
const STATE = { chua_mo: 'Chưa mở', dang_mo: 'Đang mở', tre: 'Đang trễ', het_gio: 'Hết giờ' };

/** Chọn ca mặc định: đang mở → ca gần nhất đã qua → ca sắp tới */
function pickDefault(shifts) {
  return (
    shifts.find((s) => ['dang_mo', 'tre'].includes(s.state)) ||
    [...shifts].reverse().find((s) => s.state === 'het_gio') ||
    shifts[0]
  );
}

function ConfirmBox({ code, closing, onChange, canConfirm, canReopen }) {
  const [match, setMatch] = useState(closing.items.some((it) => (it.sold ?? 0) < 0) ? null : true);
  const [note, setNote] = useState('');
  const [hours, setHours] = useState(6);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const lech = closing.mismatch && closing.mismatch !== 'khop';
  const send = async (body, ok) => {
    setBusy(true);
    setMsg('');
    try {
      const d = await api(`/cash/${code}/confirm`, { method: 'POST', body: { ...body, note } });
      setMsg(ok);
      setNote('');
      onChange(d.closing);
    } catch (e) {
      setMsg(ERR + e.message);
    } finally {
      setBusy(false);
    }
  };
  if (!canConfirm && !canReopen) return null;
  return (
    <div className="card review-box">
      <b>Kế toán / quản lý đối chiếu</b>
      {canConfirm && (
        <div className="seg">
          <span className="muted small">Sổ đồ khô:</span>
          <button className={'btn small ' + (match === true ? 'primary' : 'ghost')} onClick={() => setMatch(true)}>
            <Icon name="check-lg" /> Khớp
          </button>
          <button className={'btn small ' + (match === false ? 'danger' : 'ghost')} onClick={() => setMatch(false)}>
            <Icon name="x-lg" /> Không khớp
          </button>
        </div>
      )}
      <textarea
        placeholder={
          lech
            ? 'Ghi chú xử lý (bắt buộc khi lệch) – vd: thu ngân trả thiếu tiền thối, đã bù 36.000đ'
            : 'Ghi chú (bắt buộc khi Không khớp hoặc yêu cầu sửa)'
        }
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="seg">
        {canConfirm && (
          <button className="btn primary" disabled={busy || match === null} onClick={() => send({ stock_match: match }, 'Đã xác nhận chốt ca.')}>
            <Icon name="check2-circle" /> {lech ? 'Xác nhận đã xử lý' : 'Xác nhận'}
          </button>
        )}
      </div>
      {canReopen && (
        <div className="fix-row">
          <button
            className="btn ghost"
            disabled={busy}
            onClick={() =>
              note.trim()
                ? confirm(`Yêu cầu thu ngân sửa trong ${hours} giờ?`) && send({ action: 'reopen', hours }, 'Đã gửi yêu cầu sửa cho thu ngân.')
                : setMsg(ERR + 'Ghi vào ô ghi chú: thu ngân cần sửa gì')
            }
          >
            <Icon name="pencil-square" /> Yêu cầu thu ngân sửa
          </button>
          <span className="muted small">hạn</span>
          <select value={hours} onChange={(e) => setHours(Number(e.target.value))}>
            {[1, 2, 4, 6, 12, 24].map((h) => (
              <option key={h} value={h}>
                {h} giờ
              </option>
            ))}
          </select>
        </div>
      )}
      <Msg text={msg} />
    </div>
  );
}

function ShiftClosing({ code, manager, onBranch }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [managerEdit, setManagerEdit] = useState(false);
  const load = useCallback(() => {
    api('/cash/' + code)
      .then((d) => {
        setData(d);
        onBranch?.(d.session.branch_id);
        setErr('');
      })
      .catch((e) => setErr(e.message));
  }, [code]);
  useEffect(load, [load]);

  if (err) return <div className="error">{err}</div>;
  if (!data) return <div className="muted">Đang tải…</div>;
  const { session: s, closing: c, can_edit } = data;

  return (
    <>
      <div className="closing-head">
        <h2>
          {shiftName(s.slot_name)} ngày {dateVN(s.date).slice(0, 5)}
        </h2>
        <div className="muted">
          {s.branch_name} · mở {hhmm(s.opens_at)} · hạn gửi {hhmm(s.deadline_at)} (trễ đến {hhmm(s.closes_at)})
        </div>
      </div>

      {c.status === 'submitted' && (
        <div className="notice">
          <Icon name="inbox-fill" /> Đã nhận giao ca. Kế toán sẽ đối chiếu và xác nhận.
          {c.mismatch && <span className={'badge ' + MISMATCH[c.mismatch][1]}>{mismatchLabel(c.mismatch, c.edit_count)}</span>}
        </div>
      )}
      {c.status === 'confirmed' && (
        <div className="notice good">
          <Icon name="patch-check-fill" /> Đã xác nhận bởi {c.confirmer_name} lúc {hhmm(c.confirmed_at)}
          {c.confirm_note && ` – "${c.confirm_note}"`}
        </div>
      )}
      {c.status === 'draft' && c.confirm_note && (
        <div className="notice warn">
          <Icon name="pencil-square" />
          <span>
            {c.fix_requester_name || 'Quản lý'} {c.confirm_note.startsWith('đã duyệt') ? c.confirm_note : `yêu cầu sửa: "${c.confirm_note}"`}
            {c.fix_deadline && <> · hạn {hhmm(c.fix_deadline)}</>}. Hãy sửa và gửi lại.
          </span>
        </div>
      )}
      {c.status === 'draft' && !can_edit && s.state === 'chua_mo' && (
        <div className="text-orange">Ca này chưa mở, quay lại lúc {hhmm(s.opens_at)}.</div>
      )}
      {c.status === 'draft' && !can_edit && s.state === 'het_gio' && <div className="text-red">Đã hết giờ gửi chốt ca này.</div>}
      {c.submitted_at && (
        <div className="sent-by">
          Đã gửi lúc {hhmm(c.submitted_at)} · {c.submitter_name}
          {c.edit_count > 0 && ` · đã sửa ${c.edit_count} lần`}
        </div>
      )}

      {manager && can_edit && c.status !== 'draft' && (
        <button className="btn small ghost" style={{ alignSelf: 'flex-start', marginBottom: 12 }} onClick={() => setManagerEdit((x) => !x)}>
          <Icon name={managerEdit ? 'eye' : 'pencil'} /> {managerEdit ? 'Thôi sửa, chỉ xem' : 'Sửa số liệu (quản lý)'}
        </button>
      )}
      <ClosingForm
        code={code}
        closing={c}
        canEdit={can_edit && (!manager || c.status === 'draft' || managerEdit)}
        isManager={manager}
        onChange={() => {
          setManagerEdit(false);
          load();
        }}
      />

      {data.can_ask_edit && (
        <AskEdit
          code={code}
          request={data.my_request}
          onDone={load}
          url={`/cash/${code}/edit-request`}
          label="Xin sửa chốt ca"
          placeholder="Lý do: vd đếm nhầm bánh quy, đúng là 12 gói"
        />
      )}
      {manager && <ReviewRequests requests={data.edit_requests} onDone={load} base="/cash/edit-requests/" title="Đơn xin sửa chốt ca" />}
      {manager && <ConfirmBox code={code} closing={c} canConfirm={data.can_confirm} canReopen={data.can_reopen} onChange={() => load()} />}
    </>
  );
}

// Mục "Thu ngân": chốt ca theo từng ca trong ngày
/** Quản lý: danh sách món đồ khô thu ngân đếm khi chốt ca */
function DryTab({ branchId }) {
  return branchId ? <DryItems key={branchId} branchId={branchId} defaultOpen /> : null;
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
  // Mở 1 phiếu (từ lịch / lịch sử): sang tab Chốt ca đúng ngày, đúng ca
  const openShift = (d, s) => {
    setDate(d);
    setParams({ s });
  };

  useEffect(() => {
    if (tab !== 'shift' || !ready) return;
    setList(null);
    let alive = true; // đổi chi nhánh / ngày liên tục: bỏ kết quả cũ về muộn
    api('/cash?date=' + date + (canPick ? '&branch_id=' + branchId : ''))
      .then((d) => {
        if (!alive) return;
        setList(d.shifts);
        // Chưa chọn ca, hoặc vừa đổi chi nhánh / ngày → chọn ca mặc định. Mở từ link thông báo (?s=) thì giữ đúng ca đó.
        const cur = new URLSearchParams(window.location.search).get('s');
        if (d.shifts.length && (!cur || repick.current)) setParams({ s: pickDefault(d.shifts).code }, { replace: true });
        repick.current = false;
      })
      .catch((e) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, [date, tab, branchId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="tabs">
        <button className={tab === 'shift' ? 'on' : ''} onClick={() => setParams({})}>
          <Icon name="cash-stack" /> Chốt ca
        </button>
        <button className={tab === 'month' ? 'on' : ''} onClick={() => setParams({ tab: 'thang' })}>
          <Icon name="calendar3" /> Theo tháng
        </button>
        <button className={tab === 'history' ? 'on' : ''} onClick={() => setParams({ tab: 'lich-su' })}>
          <Icon name="clock-history" /> Lịch sử
        </button>
        {manager && (
          <button className={tab === 'dry' ? 'on' : ''} onClick={() => setParams({ tab: 'do-kho' })}>
            <Icon name="box-seam" /> Sổ đồ khô
          </button>
        )}
      </div>

      {canPick && branches.length > 0 && (
        <div className="toolbar branch-pick">
          <Icon name="shop" />
          <label className="muted small">Chi nhánh</label>
          <select
            value={branchId}
            onChange={(e) => {
              repick.current = true;
              setBranchId(Number(e.target.value));
              setParams(tab === 'shift' ? {} : { tab: params.get('tab'), ...(params.get('d') ? { d: params.get('d') } : {}) });
            }}
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {!ready ? (
        <div className="muted">Đang tải…</div>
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
          onDate={(d) => setParams({ tab: 'lich-su', d }, { replace: true })}
          onOpen={openShift}
        />
      ) : tab === 'dry' ? (
        <DryTab branchId={branchId} />
      ) : (
        <>
          <div className="toolbar">
            <DateInput
              value={date}
              max={todayVN()}
              onChange={(e) => {
                repick.current = true;
                setDate(e.target.value);
                setParams({});
              }}
            />
          </div>
          {err && <div className="error">{err}</div>}
          {!list ? (
            <div className="muted">Đang tải…</div>
          ) : !list.length ? (
            <div className="card muted">Chưa có ca chốt nào.</div>
          ) : (
            <>
              <div className="shift-chips">
                {list.map((x) => {
                  const [label, color] = STATUS[x.status] || STATUS.draft;
                  const manyBranches = new Set(list.map((y) => y.branch_name)).size > 1;
                  return (
                    <button key={x.code} className={'shift-chip' + (x.code === code ? ' on' : '')} onClick={() => setParams({ s: x.code })}>
                      <b>{shiftName(x.slot_name)}</b>
                      <small>{manyBranches ? x.branch_name + ' · ' : ''}{x.date !== date ? dateVN(x.date).slice(0, 5) + ' · ' : ''}{STATE[x.state]}</small>
                      <span className={'badge ' + color}>{label}</span>
                      {x.mismatch && x.status !== 'draft' && (
                        <span className={'badge ' + MISMATCH[x.mismatch][1]}>{mismatchLabel(x.mismatch, x.edit_count)}</span>
                      )}
                    </button>
                  );
                })}
              </div>
              {code && <ShiftClosing key={code} code={code} manager={manager} onBranch={(id) => canPick && id !== branchId && setBranchId(id)} />}
            </>
          )}
        </>
      )}
    </>
  );
}
