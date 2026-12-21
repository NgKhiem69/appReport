// Danh sách thẻ phiên báo cáo (dùng ở Việc hôm nay và Danh sách báo cáo)
import { Link } from 'react-router-dom';
import { ROLE_LABEL, STATE_LABEL, SUB_LABEL, hhmm } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';

export function StatusBadges({ state, subStatus, timeliness }) {
  const st = subStatus || 'none';
  const subCls = { none: 'gray', draft: 'gray', pending: 'yellow', approved: 'green', rejected: 'red' }[st];
  return (
    <span className="badges">
      <span className={'badge ' + subCls}>{SUB_LABEL[st]}</span>
      {timeliness === 'tre' && <span className="badge orange">Nộp trễ</span>}
      {(!subStatus || subStatus === 'draft') && (
        <span className={'badge ' + ({ dang_mo: 'blue', tre: 'orange', het_gio: 'red', chua_mo: 'gray' }[state])}>
          {STATE_LABEL[state]}
        </span>
      )}
    </span>
  );
}

export default function SessionList({ sessions, showBranch }) {
  // Hiện tên chi nhánh khi danh sách gồm nhiều chi nhánh (kể cả quản trị có gắn chi nhánh riêng)
  const many = new Set(sessions.map((s) => s.branch_id)).size > 1;
  showBranch = showBranch || many;
  if (!sessions.length) return <div className="card muted">Không có khung báo cáo nào.</div>;
  return (
    <div className="list">
      {sessions.map((s) => (
        <Link key={s.id} to={'/bao-cao?s=' + s.code} className="card row-card">
          <div className="grow">
            <div className="row-title">
              {s.slot_name} <span className="muted">· {ROLE_LABEL[s.role]}</span>
              {showBranch && <span className="muted"> · {s.branch_name}</span>}
            </div>
            <div className="muted small">
              {hhmm(s.opens_at)} · hạn {hhmm(s.deadline_at)} · nhận đến {hhmm(s.closes_at)} · {s.item_count} ảnh
              {s.submitter_name && ` · ${s.submitter_name}`}
            </div>
            <StatusBadges state={s.state} subStatus={s.sub_status} timeliness={s.timeliness} />
          </div>
          <div className="row-side">
            {s.ai_avg != null && <div className={'score ' + (s.ai_avg >= 40 ? 'good' : 'bad')}>{s.ai_avg}</div>}
            {s.flagged > 0 && <div className="badge red"><Icon name="exclamation-triangle-fill" /> {s.flagged}</div>}
          </div>
        </Link>
      ))}
    </div>
  );
}
