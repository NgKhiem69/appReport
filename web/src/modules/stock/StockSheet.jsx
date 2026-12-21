// Phiếu sổ tồn 1 ngày: nhập số, kiểm tra lỗi, gửi; quản lý xác nhận / yêu cầu sửa
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, dateVN, hhmm } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import LineCard from './LineCard.jsx';
import { AskEdit, ReviewRequests } from './EditRequest.jsx';
import { fmt, hasError, isDone } from './calc.js';

const STATUS = { draft: ['Chưa gửi', 'gray'], submitted: ['Đã gửi', 'blue'], confirmed: ['Đã xác nhận', 'green'] };
const toForm = (lines) =>
  lines.map((l) => ({ ...l, ...Object.fromEntries(['opening', 'imported', 'exported', 'closing'].map((k) => [k, l[k] == null ? '' : String(l[k]).replace('.', ',')])) }));
const payload = (lines) => lines.map(({ item_id, opening, imported, closing, note }) => ({ item_id, opening, imported, closing, note }));

/** Lịch sử sửa sổ sau khi gửi: ai sửa, lúc nào, sửa số nào */
export function ChangeLog({ changes }) {
  if (!changes?.length) return null;
  return (
    <div className="card change-log">
      <b><Icon name="clock-history" /> Lịch sử sửa ({changes.length})</b>
      {changes.map((c, i) => (
        <div key={i} className="change">
          <div className="muted small">
            {hhmm(c.created_at)} {dateVN(c.created_at.slice(0, 10)).slice(0, 5)} · {c.is_manager && !/^quản lý/i.test(c.user_name) ? 'Quản lý ' : ''}<b>{c.user_name}</b>
          </div>
          <ul>
            {c.changes.filter((x) => x.field !== 'exported').map((x, j) => (
              <li key={j}>{x.name}: {x.label} <s>{fmt(x.from)}</s> → <b>{fmt(x.to)}</b></li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Issues({ issues, ai, aiStatus, empty }) {
  if (empty && !issues?.length) return <div className="issues none"><Icon name="info-circle" /> Chưa nhập dữ liệu.</div>;
  if (!issues?.length) return <div className="issues good"><Icon name="shield-check" /> Không thấy sai sót.</div>;
  const errs = issues.filter((i) => i.level === 'error');
  return (
    <div className={'issues ' + (errs.length ? 'bad' : 'warn')}>
      <b>{errs.length ? `${errs.length} sai sót` : 'Cần xem lại'}</b>
      <ul>
        {issues.map((i) => (
          <li key={i.text} className={i.level === 'error' ? '' : 'w'}>
            <Icon name={i.level === 'error' ? 'x-circle-fill' : 'exclamation-triangle-fill'} /> {i.text}
          </li>
        ))}
      </ul>
      {aiStatus === 'pending' && <div className="ai-note muted"><Icon name="robot" /> AI đang phân tích…</div>}
      {ai && (
        <div className="ai-note">
          <div><Icon name="robot" /> <b>AI nhận xét:</b> {ai.summary}</div>
          {ai.causes?.length > 0 && <ul>{ai.causes.map((c) => <li key={c}>{c}</li>)}</ul>}
        </div>
      )}
    </div>
  );
}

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
      <b>Quản lý xử lý phiếu</b>
      <textarea rows={2} placeholder="Ghi chú: cách xử lý, hoặc nhân viên cần sửa gì" value={note} onChange={(e) => setNote(e.target.value)} />
      {err && <div className="error">{err}</div>}
      <div className="seg">
        {data.can_confirm && (
          <button className="btn primary" onClick={() => act({})}>
            <Icon name="check2-circle" /> Xác nhận đã xử lý
          </button>
        )}
        {data.can_reopen && (
          <>
            <button className="btn ghost" onClick={() => act({ action: 'reopen', hours })}>
              <Icon name="arrow-counterclockwise" /> Yêu cầu sửa
            </button>
            <select value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label="Hạn sửa">
              {[1, 2, 4, 8, 24].map((h) => <option key={h} value={h}>trong {h} giờ</option>)}
            </select>
          </>
        )}
      </div>
    </div>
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
  const shown = lines.filter(
    (l) =>
      (filter === 'all' || (filter === 'todo' && !isDone(l)) || (filter === 'bad' && errs.includes(l))) &&
      (!q.trim() || l.name.toLowerCase().includes(q.trim().toLowerCase())),
  );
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
      if (nErr && !confirm(`Sổ còn ${nErr} sai sót. Vẫn gửi? Quản lý sẽ được báo để kiểm tra.`)) return;
    }
    setBusy(true);
    try {
      const r = await api(`/stock/sheets/${s.code}${submit ? '/submit' : ''}`, { method: submit ? 'POST' : 'PUT', body: { lines: payload(lines), note } });
      setMsg({
        ok: true,
        text: submit ? 'Đã gửi sổ.' : s.status === 'draft' ? 'Đã lưu nháp.' : r.changed ? 'Đã lưu thay đổi – đã báo cho quản lý và nhân viên.' : 'Không có số nào thay đổi.',
      });
      setManagerEdit(false);
      reload();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const [label, color] = STATUS[s.status];
  return (
    <div className="stock-sheet">
      <div className="card sheet-head">
        <div className="grow">
          <b className="sheet-title">{s.book_label} ngày {dateVN(s.date)}</b>
          <div className="muted small">
            {s.branch_name} · nhập {hhmm(s.opens_at)} – hạn {hhmm(s.deadline_at)} (trễ đến {hhmm(s.closes_at)})
            {s.prev_date ? ` · tồn đầu lấy từ sổ ngày ${dateVN(s.prev_date)}` : ' · chưa có sổ hôm trước'}
          </div>
          {s.user_name && <div className="muted small">Người nhập: {s.user_name}{s.submitted_at ? ` · gửi lúc ${hhmm(s.submitted_at)}` : ''}{s.edit_count ? ` · sửa ${s.edit_count} lần` : ''}</div>}
        </div>
        <span className={'badge ' + color}>{label}</span>
      </div>

      {s.fix_deadline && s.status === 'draft' && (
        <div className="notice warn">
          <Icon name="pencil-square" /> Quản lý yêu cầu sửa: <b>{s.confirm_note}</b> — hạn {hhmm(s.fix_deadline)} {dateVN(s.fix_deadline.slice(0, 10)).slice(0, 5)}
        </div>
      )}
      {s.status === 'confirmed' && (
        <div className="notice good">
          <Icon name="check2-circle" /> {s.confirmer_name} đã xác nhận{s.confirm_note ? `: ${s.confirm_note}` : ''}
        </div>
      )}
      {!data.can_edit && !manager && (
        <>
          <div className="notice">
            <Icon name="lock" /> {s.status === 'confirmed' ? 'Sổ đã được quản lý xác nhận nên đã khóa.' : 'Sổ ngày cũ đã khóa.'} Cần sửa thì bấm “Xin sửa sổ”, quản lý duyệt là sửa được.
          </div>
          <AskEdit code={s.code} request={data.my_request} onDone={reload} />
        </>
      )}
      {data.can_edit && !manager && data.my_request?.status === 'approved' && (
        <div className="notice good"><Icon name="unlock" /> {data.my_request.decider_name} đã duyệt cho bạn sửa đến {hhmm(data.my_request.until)}. Mỗi số sửa đều được ghi lại.</div>
      )}
      {manager && <ReviewRequests requests={data.requests} onDone={reload} />}
      {editable && (
        <div className="notice how">
          <Icon name="info-circle" /> Chỉ cần ghi <b>Nhập</b> (không nhập hàng thì để trống) và <b>Tồn cuối</b>.
          {s.prev_date ? ' Tồn đầu lấy từ tồn cuối hôm trước,' : ' Ngày đầu chưa có sổ trước: ghi thêm tồn đầu,'} Xuất app tự tính.
        </div>
      )}

      {(manager || s.status !== 'draft' || issues.some((i) => i.level === 'error')) && <Issues issues={issues} ai={s.ai_note} aiStatus={s.ai_status} empty={done === 0} />}
      {manager && (data.can_confirm || data.can_reopen) && <ManagerBox data={data} reload={reload} code={s.code} />}
      <div className="seg">
        <Link className="btn ghost small" to={`/so-ton/in/${s.code}`}><Icon name="file-earmark-pdf" /> Xem / tải PDF</Link>
        {manager && s.status !== 'draft' && !managerEdit && (
          <button className="btn ghost small" onClick={() => setManagerEdit(true)}><Icon name="pencil" /> Sửa số liệu (quản lý)</button>
        )}
      </div>
      {manager && managerEdit && (
        <div className="notice warn"><Icon name="megaphone" /> Mọi số quản lý sửa sẽ được báo chung: chuông của quản lý và nhân viên, và nhóm Zalo (nếu bật).</div>
      )}

      <div className="progress">
        <div className="bar"><span style={{ width: (lines.length ? (done / lines.length) * 100 : 0) + '%' }} /></div>
        <small>Đã nhập <b>{done}/{lines.length}</b> món</small>
      </div>
      <div className="chips">
        <button type="button" className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>Tất cả</button>
        <button type="button" className={filter === 'todo' ? 'on' : ''} onClick={() => setFilter('todo')}>Chưa nhập ({lines.length - done})</button>
        <button type="button" className={(filter === 'bad' ? 'on ' : '') + (errs.length ? 'warn' : '')} onClick={() => setFilter('bad')}>Có sai ({errs.length})</button>
        <input className="sc-search" placeholder="Tìm món…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {groups.map((g) => (
        <section key={g.name} className="ln-group">
          <h3>{g.name}</h3>
          <div className="ln-list">
            {g.lines.map((l) => (
              <LineCard key={l.item_id} line={l} set={setLine(l.item_id)} editable={editable} editOpening={editOpening} flagged={!dirty.current && flagged.has(l.item_id)} />
            ))}
          </div>
        </section>
      ))}
      {!shown.length && <div className="card muted">Không có món nào ở mục này.</div>}

      {editable && (
        <div className="card sheet-actions">
          <label className="muted small">Ghi chú (nếu có)</label>
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="vd hàng nhập chiều nay chưa có hóa đơn" />
          {msg && <div className={msg.ok ? 'ok-msg' : 'error'}>{msg.text}</div>}
          <div className="seg">
            <button className="btn ghost" disabled={busy} onClick={() => save(false)}><Icon name="save" /> {s.status === 'draft' ? 'Lưu nháp' : 'Lưu thay đổi'}</button>
            {s.status === 'draft' && (
              <button className="btn primary" disabled={busy} onClick={() => save(true)}><Icon name="send" /> Gửi sổ</button>
            )}
            {manager && managerEdit && (
              <button className="btn ghost" disabled={busy} onClick={() => { setManagerEdit(false); setLines(toForm(s.lines)); setIssues(s.issues); dirty.current = false; }}>Hủy sửa</button>
            )}
          </div>
        </div>
      )}
      <ChangeLog changes={s.changes} />
      {!editable && msg && <div className={msg.ok ? 'ok-msg' : 'error'}>{msg.text}</div>}
    </div>
  );
}
