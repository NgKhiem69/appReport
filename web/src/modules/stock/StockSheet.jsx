// Phiếu sổ tồn 1 ngày: nhập số, kiểm tra lỗi, gửi; quản lý xác nhận / yêu cầu sửa
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, dateVN, hhmm } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { CountGroup, CountRow } from './CountRow.jsx';
import CountFilter, { matchFilter } from './CountFilter.jsx';
import IssueList from './IssueList.jsx';
import ChangeLog from './ChangeLog.jsx';
import { AskEdit, ReviewRequests } from './EditRequest.jsx';
import { cleanNum, exportNegative, exportOf, fmt, hasError, isDone, openingWrong } from './calc.js';
import { t } from '../../core/lang/index.js';

const STATUS = { draft: [t('Chưa gửi'), 'gray'], submitted: [t('Đã gửi'), 'blue'], confirmed: [t('Đã xác nhận'), 'green'] };
const toForm = (lines) =>
  lines.map((l) => ({ ...l, ...Object.fromEntries(['opening', 'imported', 'exported', 'closing'].map((k) => [k, l[k] == null ? '' : String(l[k]).replace('.', ',')])) }));
const payload = (lines) => lines.map(({ item_id, opening, imported, closing, note }) => ({ item_id, opening, imported, closing, note }));

function ManagerBox({ data, reload, code }) {
  const [note, setNote] = useState('');
  const [hours, setHours] = useState(2);
  const [err, setErr] = useState('');
  const act = async (body) => {
    setErr('');
    try {
      await api(`/stock/sheets/${code}/confirm`, { method: 'POST', body: { note, ...body } });
      setNote('');
      reload();
    } catch (e) {
      setErr(e.message);
    }
  };
  return (
    <div className="card confirm-box">
      <b>{t('Quản lý xử lý')}</b>
      <textarea rows={2} placeholder={t('Ghi chú: cách xử lý, hoặc nhân viên cần sửa gì')} value={note} onChange={(e) => setNote(e.target.value)} />
      {err && <div className="error">{err}</div>}
      {data.can_confirm && <button className="btn primary" onClick={() => act({})}><Icon name="check2-circle" /> {t('Xác nhận đã xử lý')}</button>}
      {data.can_reopen && (
        <div className="fix-row">
          <button className="btn ghost grow" onClick={() => act({ action: 'reopen', hours })}>{t('Yêu cầu sửa')}</button>
          <select value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label={t('Hạn sửa')}>
            {[1, 2, 4, 8, 24].map((h) => <option key={h} value={h}>{t`trong ${h} giờ`}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}

/** Đổi 1 dòng sổ thành thông tin hiển thị của CountRow */
function StockRow({ line: l, set, editable, editOpening, flagged }) {
  const oBad = openingWrong(l), xBad = exportNegative(l);
  const change = (k) => (v) => set(k, cleanNum(v));
  const hints = [];
  if (oBad) hints.push({ text: t`Tồn cuối hôm trước là ${fmt(l.prev_closing)}` });
  if (xBad) hints.push({ text: t('Tồn cuối nhiều hơn tồn đầu + nhập. Quên ghi Nhập hay đếm sai?') });
  return (
    <CountRow
      name={l.name} brand={l.brand}
      opening={l.opening} imported={l.imported} closing={l.closing} used={fmt(exportOf(l))} usedLabel={t('Xuất')}
      edit={editable ? { opening: editOpening && change('opening'), imported: change('imported'), closing: change('closing') } : undefined}
      bad={{ opening: oBad, used: xBad }}
      tone={oBad || xBad || flagged ? 'is-bad' : ''}
      hints={hints}
    />
  );
}

/** Phiếu sổ tồn 1 ngày: nhập theo nhóm, tô đỏ chỗ lệch, có sai vẫn gửi được */
export default function StockSheet({ data, reload, manager }) {
  const s = data.sheet;
  const [lines, setLines] = useState(() => toForm(s.lines));
  const [note, setNote] = useState(s.note || '');
  const [issues, setIssues] = useState(s.issues);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [managerEdit, setManagerEdit] = useState(false);
  const editable = data.can_edit && (!manager || s.status === 'draft' || managerEdit);
  // Tồn đầu tự lấy từ sổ hôm trước; chỉ ghi tay khi chưa có sổ trước (ngày đầu) hoặc quản lý sửa
  const editOpening = manager || !s.prev_date;
  const dirty = useRef(false);

  useEffect(() => {
    setLines(toForm(s.lines));
    setNote(s.note || '');
    setIssues(s.issues);
    dirty.current = false;
  }, [s]);

  // Kiểm tra lại sai sót khi đang gõ
  useEffect(() => {
    if (!editable || !dirty.current) return;
    const id = setTimeout(() => {
      api(`/stock/sheets/${s.code}/check`, { method: 'POST', body: { lines: payload(lines) } }).then((d) => setIssues(d.issues)).catch(() => {});
    }, 500);
    return () => clearTimeout(id);
  }, [lines, editable, s.code]);

  const setLine = (id) => (k, v) => {
    dirty.current = true;
    setLines((ls) => ls.map((l) => (l.item_id === id ? { ...l, [k]: v } : l)));
  };
  const flagged = useMemo(() => new Set(issues.filter((i) => i.level === 'error').map((i) => i.item_id)), [issues]);
  const errs = lines.filter((l) => hasError(l) || (!dirty.current && flagged.has(l.item_id)));
  const done = lines.filter(isDone).length;
  const shown = lines.filter((l) => matchFilter(filter, q, { name: l.name, done: isDone(l), bad: errs.includes(l) }));
  const groups = [];
  for (const l of shown) {
    const g = groups.at(-1);
    if (g && g.name === (l.grp || 'Khác')) g.lines.push(l);
    else groups.push({ name: l.grp || 'Khác', lines: [l] });
  }

  const save = async (submit) => {
    setMsg(null);
    if (submit) {
      const nErr = issues.filter((i) => i.level === 'error').length;
      if (nErr && !confirm(t`Sổ còn ${nErr} chỗ sai. Vẫn gửi? Quản lý sẽ được báo để kiểm tra.`)) return;
    }
    setBusy(true);
    try {
      const r = await api(`/stock/sheets/${s.code}${submit ? '/submit' : ''}`, { method: submit ? 'POST' : 'PUT', body: { lines: payload(lines), note } });
      setMsg({
        ok: true,
        text: submit ? t('Đã gửi sổ.') : s.status === 'draft' ? t('Đã lưu nháp.') : r.changed ? t('Đã lưu và báo cho quản lý, nhân viên.') : t('Không có số nào thay đổi.'),
      });
      setManagerEdit(false);
      reload();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const cancelEdit = () => {
    setManagerEdit(false);
    setLines(toForm(s.lines));
    setIssues(s.issues);
    dirty.current = false;
  };

  const [label, color] = STATUS[s.status];
  const showIssues = done > 0 && (manager || s.status !== 'draft' || issues.some((i) => i.level === 'error'));
  const message = msg && <div className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</div>;
  return (
    <>
      <div className="card book-head">
        <div className="grow">
          <span className={'badge ' + color}>{label}</span>
          <div>{t('Ghi lúc')} {hhmm(s.opens_at)}{t(', hạn')} {hhmm(s.deadline_at)}{t(', nhận trễ đến')} {hhmm(s.closes_at)}</div>
          <div className="muted small">
            {s.user_name ? `${s.user_name}${s.submitted_at ? t` gửi lúc ${hhmm(s.submitted_at)}` : t(' đang ghi')}${s.edit_count ? t`, đã sửa ${s.edit_count} lần` : ''}` : s.branch_name}
          </div>
        </div>
        <Link className="round-btn" to={`/so-ton/in/${s.code}`} aria-label={t('Xem hoặc tải PDF')} title={t('Xem hoặc tải PDF')}><Icon name="file-earmark-pdf" /></Link>
      </div>

      {s.fix_deadline && s.status === 'draft' && (
        <div className="notice warn"><Icon name="pencil-square" /> {t('Quản lý yêu cầu sửa:')} {s.confirm_note}{t('. Hạn')} {hhmm(s.fix_deadline)} {dateVN(s.fix_deadline.slice(0, 10)).slice(0, 5)}</div>
      )}
      {s.status === 'confirmed' && <div className="notice good"><Icon name="check2-circle" /> {s.confirmer_name} {t('đã xác nhận')}{s.confirm_note ? `: ${s.confirm_note}` : ''}</div>}
      {!data.can_edit && !manager && (
        <>
          <div className="notice"><Icon name="lock" /> {s.status === 'confirmed' ? t('Quản lý đã xác nhận nên sổ đã khóa.') : t('Sổ ngày cũ đã khóa.')} {t('Cần sửa thì xin quản lý duyệt.')}</div>
          <AskEdit code={s.code} request={data.my_request} onDone={reload} />
        </>
      )}
      {data.can_edit && !manager && data.my_request?.status === 'approved' && (
        <div className="notice good"><Icon name="unlock" /> {data.my_request.decider_name} {t('cho bạn sửa đến')} {hhmm(data.my_request.until)}{t('. Mỗi số sửa đều được ghi lại.')}</div>
      )}
      {!editable && message}

      <div className="book">
        <div className="book-main">
          {editable && (
            <p className="muted book-how">
              {t('Ghi số')} <b>{t('Nhập')}</b> {t('(không có thì để trống) và')} <b>{t('Tồn cuối')}</b>. {s.prev_date ? t('Tồn đầu lấy từ sổ hôm trước, ') : t('Sổ đầu tiên nên ghi thêm Tồn đầu, ')}{t('Xuất tự tính.')}
            </p>
          )}
          <CountFilter total={lines.length} done={done} bad={errs.length} filter={filter} setFilter={setFilter} q={q} setQ={setQ} />
          {groups.map((g) => (
            <CountGroup key={g.name} title={g.name === 'Khác' ? t('Khác') : g.name} used={t('Xuất')}>
              {g.lines.map((l) => (
                <StockRow key={l.item_id} line={l} set={setLine(l.item_id)} editable={editable} editOpening={editOpening} flagged={!dirty.current && flagged.has(l.item_id)} />
              ))}
            </CountGroup>
          ))}
          {!shown.length && <div className="card muted">{t('Không có món nào ở mục này.')}</div>}
          {editable ? (
            <div className="card">
              <label htmlFor="stock-note">{t('Ghi chú (nếu có)')}</label>
              <textarea id="stock-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Vd: hàng nhập chiều nay chưa có hóa đơn')} />
            </div>
          ) : (
            s.note && <div className="card"><b>{t('Ghi chú:')}</b> {s.note}</div>
          )}
        </div>

        <aside className="book-side">
          {editable && (
            <div className="card sticky-actions book-bar">
              {message}
              {managerEdit && <p className="small muted">{t('Số bạn sửa sẽ được báo cho nhân viên.')}</p>}
              <div className="book-bar-info"><b>{done}/{t`${lines.length} món`}</b>{errs.length > 0 && <span className="text-red">{t`${errs.length} chỗ sai`}</span>}</div>
              <div className="book-bar-btns">
                {managerEdit && <button className="btn ghost" disabled={busy} onClick={cancelEdit}>{t('Hủy')}</button>}
                {s.status === 'draft' && <button className="btn ghost" disabled={busy} onClick={() => save(false)}>{t('Lưu nháp')}</button>}
                <button className="btn primary" disabled={busy} onClick={() => save(s.status === 'draft')}>{busy ? t('Đang gửi…') : s.status === 'draft' ? t('Gửi sổ') : t('Lưu thay đổi')}</button>
              </div>
            </div>
          )}
          {manager && s.status !== 'draft' && !managerEdit && data.can_edit && (
            <button className="btn ghost book-first" onClick={() => setManagerEdit(true)}><Icon name="pencil" /> {t('Sửa số trong sổ')}</button>
          )}
          {manager && data.requests?.length > 0 && <div className="book-first"><ReviewRequests requests={data.requests} onDone={reload} /></div>}
          {showIssues && <div className="book-first"><IssueList issues={issues} ai={s.ai_note} aiStatus={s.ai_status} okText={t('Không thấy chỗ sai.')} /></div>}
          {manager && (data.can_confirm || data.can_reopen) && <ManagerBox data={data} reload={reload} code={s.code} />}
          <ChangeLog changes={s.changes} />
        </aside>
      </div>
    </>
  );
}
