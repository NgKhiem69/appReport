import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, dateVN, hhmm, todayVN } from '../../core/api.js';
import { useAuth, isManager } from '../../core/App.jsx';
import { Icon, ERR, Msg } from '../../core/Icon.jsx';
import ClosingForm from './ClosingForm.jsx';
import Closings from './Closings.jsx';
import './cash.css';

const shiftName = (n) => n.replace(/^Thu ngân cuối ca\s*/i, 'Chốt ca ');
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
  const [match, setMatch] = useState(null);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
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
      <textarea placeholder="Ghi chú (bắt buộc khi Không khớp hoặc trả lại)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="seg">
        {canConfirm && (
          <button className="btn primary" disabled={busy || match === null} onClick={() => send({ stock_match: match }, 'Đã xác nhận chốt ca.')}>
            <Icon name="check2-circle" /> Xác nhận
          </button>
        )}
        {canReopen && (
          <button
            className="btn ghost"
            disabled={busy}
            onClick={() => confirm('Trả lại để thu ngân sửa và gửi lại?') && send({ action: 'reopen' }, 'Đã trả lại cho thu ngân.')}
          >
            <Icon name="arrow-counterclockwise" /> Trả lại cho thu ngân sửa
          </button>
        )}
      </div>
      <Msg text={msg} />
      {closing.confirm_note && closing.status === 'draft' && <div className="muted small">Lý do trả lại: {closing.confirm_note}</div>}
    </div>
  );
}

function ShiftClosing({ code, manager }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => {
    api('/cash/' + code)
      .then((d) => {
        setData(d);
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
          {s.branch_name} · mở {hhmm(s.opens_at)} · hạn gửi {hhmm(s.closes_at)}
        </div>
      </div>

      {c.status === 'submitted' && (
        <div className="notice">
          <Icon name="inbox-fill" /> Đã nhận giao ca. Kế toán sẽ đối chiếu và xác nhận.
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
          <Icon name="arrow-counterclockwise" /> Quản lý trả lại: "{c.confirm_note}". Hãy sửa và gửi lại.
        </div>
      )}
      {c.status === 'draft' && !can_edit && s.state === 'chua_mo' && (
        <div className="text-orange">Ca này chưa mở, quay lại lúc {hhmm(s.opens_at)}.</div>
      )}
      {c.status === 'draft' && !can_edit && s.state === 'het_gio' && <div className="text-red">Đã hết giờ gửi chốt ca này.</div>}
      {c.submitted_at && (
        <div className="sent-by">
          Đã gửi lúc {hhmm(c.submitted_at)} · {c.submitter_name}
        </div>
      )}

      <ClosingForm
        code={code}
        closing={c}
        canEdit={can_edit}
        isManager={manager}
        onChange={() => load()}
      />

      {manager && <ConfirmBox code={code} closing={c} canConfirm={data.can_confirm} canReopen={data.can_reopen} onChange={() => load()} />}
    </>
  );
}

// Mục "Thu ngân": chốt ca theo từng ca trong ngày
export default function Cashier() {
  const { user } = useAuth();
  const manager = isManager(user);
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'lich-su' && manager ? 'history' : 'shift';
  const [date, setDate] = useState(todayVN());
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const code = params.get('s');

  useEffect(() => {
    if (tab !== 'shift') return;
    setList(null);
    api('/cash?date=' + date)
      .then((d) => {
        setList(d.shifts);
        if (!code && d.shifts.length) setParams({ s: pickDefault(d.shifts).code }, { replace: true });
      })
      .catch((e) => setErr(e.message));
  }, [date, tab]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {manager && (
        <div className="tabs">
          <button className={tab === 'shift' ? 'on' : ''} onClick={() => setParams({})}>
            <Icon name="cash-stack" /> Chốt ca
          </button>
          <button className={tab === 'history' ? 'on' : ''} onClick={() => setParams({ tab: 'lich-su' })}>
            <Icon name="clock-history" /> Lịch sử
          </button>
        </div>
      )}

      {tab === 'history' ? (
        <Closings />
      ) : (
        <>
          <div className="toolbar">
            <input
              type="date"
              value={date}
              max={todayVN()}
              onChange={(e) => {
                setDate(e.target.value);
                setParams({});
              }}
            />
          </div>
          {err && <div className="error">{err}</div>}
          {!list ? (
            <div className="muted">Đang tải…</div>
          ) : !list.length ? (
            <div className="card muted">
              Chưa có ca chốt nào. Quản lý cần tạo khung thu ngân (“Khung &amp; ảnh mẫu” → Tạo khung 4 ca – Thu ngân).
            </div>
          ) : (
            <>
              <div className="shift-chips">
                {list.map((x) => {
                  const [label, color] = STATUS[x.status] || STATUS.draft;
                  return (
                    <button key={x.code} className={'shift-chip' + (x.code === code ? ' on' : '')} onClick={() => setParams({ s: x.code })}>
                      <b>{shiftName(x.slot_name)}</b>
                      <small>{x.date !== date ? dateVN(x.date).slice(0, 5) + ' · ' : ''}{STATE[x.state]}</small>
                      <span className={'badge ' + color}>{label}</span>
                      {x.cash_diff != null && x.cash_diff !== 0 && x.status !== 'draft' && (
                        <span className="badge red">Lệch két</span>
                      )}
                    </button>
                  );
                })}
              </div>
              {code && <ShiftClosing key={code} code={code} manager={manager} />}
            </>
          )}
        </>
      )}
    </>
  );
}
