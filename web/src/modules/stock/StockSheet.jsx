import { useEffect, useMemo, useRef, useState } from 'react';
import { api, dateVN, hhmm } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import LineCard from './LineCard.jsx';
import { hasError, isDone } from './calc.js';

const STATUS = { draft: ['Chưa gửi', 'gray'], submitted: ['Đã gửi', 'blue'], confirmed: ['Đã xác nhận', 'green'] };
const toForm = (lines) =>
  lines.map((l) => ({ ...l, ...Object.fromEntries(['opening', 'imported', 'exported', 'closing'].map((k) => [k, l[k] == null ? '' : String(l[k]).replace('.', ',')])) }));
const payload = (lines) => lines.map(({ item_id, opening, imported, exported, closing, note }) => ({ item_id, opening, imported, exported, closing, note }));

function Issues({ issues, ai, aiStatus }) {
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
      (!q || l.name.toLowerCase().includes(q.toLowerCase())),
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
      await api(`/stock/sheets/${s.code}${submit ? '/submit' : ''}`, { method: submit ? 'POST' : 'PUT', body: { lines: payload(lines), note } });
      setMsg({ ok: true, text: submit ? 'Đã gửi sổ.' : 'Đã lưu nháp.' });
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
      {!data.can_edit && s.status === 'draft' && !manager && (
        <div className="notice"><Icon name="clock" /> Sổ chỉ nhập được từ {hhmm(s.opens_at)} đến {hhmm(s.closes_at)}.</div>
      )}

      {(manager || s.status !== 'draft' || issues.some((i) => i.level === 'error')) && <Issues issues={issues} ai={s.ai_note} aiStatus={s.ai_status} />}
      {manager && (data.can_confirm || data.can_reopen) && <ManagerBox data={data} reload={reload} code={s.code} />}
      {manager && s.status === 'submitted' && !managerEdit && (
        <button className="btn ghost small" onClick={() => setManagerEdit(true)}><Icon name="pencil" /> Sửa số liệu (quản lý)</button>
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
              <LineCard key={l.item_id} line={l} set={setLine(l.item_id)} editable={editable} flagged={!dirty.current && flagged.has(l.item_id)} />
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
          </div>
        </div>
      )}
      {!editable && msg && <div className={msg.ok ? 'ok-msg' : 'error'}>{msg.text}</div>}
    </div>
  );
}
