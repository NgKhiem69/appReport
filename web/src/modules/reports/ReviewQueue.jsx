// Trang Duyệt báo cáo (quản lý): báo cáo chờ duyệt, xem ảnh + kết quả AI, Đạt / Không đạt
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ROLE_LABEL, hhmm, dateVN } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';

const TABS = [
  ['pending', 'Chờ duyệt'],
  ['approved', 'Đã đạt'],
  ['rejected', 'Không đạt'],
];

export default function ReviewQueue() {
  const [tab, setTab] = useState('pending');
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    setRows(null);
    api('/reviews?status=' + tab)
      .then((d) => setRows(d.submissions))
      .catch((e) => setErr(e.message));
  }, [tab]);

  return (
    <>
      <div className="tabs">
        {TABS.map(([k, l]) => (
          <button key={k} className={'tab' + (tab === k ? ' active' : '')} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>
      {err && <div className="error">{err}</div>}
      {!rows ? (
        <div className="muted">Đang tải…</div>
      ) : !rows.length ? (
        <div className="card muted">Không có báo cáo nào.</div>
      ) : (
        <div className="list">
          {rows.map((r) => (
            <Link key={r.id} to={'/bao-cao?s=' + r.code} className="card row-card">
              <div className="grow">
                <div className="row-title">
                  {r.slot_name} <span className="muted">· {ROLE_LABEL[r.role]} · {r.branch_name}</span>
                </div>
                <div className="muted small">
                  {dateVN(r.date)} · {r.submitter_name} nộp lúc {hhmm(r.submitted_at)} · {r.photo_count} ảnh
                </div>
                <span className="badges">
                  {r.timeliness === 'tre' ? <span className="badge orange">Nộp trễ</span> : <span className="badge green">Đúng hạn</span>}
                  {r.ai_bad > 0 && <span className="badge yellow">AI: {r.ai_bad} ảnh cần xem</span>}
                  {r.flagged > 0 && <span className="badge red"><Icon name="exclamation-triangle-fill" /> {r.flagged} ảnh có cảnh báo</span>}
                </span>
              </div>
              {r.ai_avg != null && <div className={'score ' + (r.ai_avg >= 40 ? 'good' : 'bad')}>{r.ai_avg}</div>}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
