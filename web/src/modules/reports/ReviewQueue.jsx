// Trang Duyệt báo cáo (quản lý): báo cáo chờ duyệt kèm ảnh thu nhỏ, bấm vào để so ảnh và duyệt
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, hhmm, dateVN } from '../../core/api.js';
import ReportTabs from './ReportTabs.jsx';
import { useBranch } from '../../core/branch.js';
import BranchPicker from '../../core/BranchPicker.jsx';
import { Icon } from '../../core/Icon.jsx';
import { slotTitle } from './state.js';
import { t } from '../../core/lang/index.js';
import './lists.css';

const FILTERS = [
  ['pending', t('Chờ duyệt'), t('Không còn báo cáo nào chờ duyệt.')],
  ['approved', t('Đã đạt'), t('Chưa có báo cáo nào đạt.')],
  ['rejected', t('Không đạt'), t('Không có báo cáo nào bị trả lại.')],
];

function ReviewCard({ r, waiting }) {
  const more = r.photo_count - r.photos.length;
  return (
    <Link to={'/bao-cao?s=' + r.code} className="card rv-card">
      <div className="rv-pics">
        {r.photos.map((src) => <img key={src} src={src} alt="" loading="lazy" />)}
        {!r.photos.length && <span className="rv-none">{r.photo_count ? t('Ảnh đã tự xóa sau thời gian lưu') : t('Chỉ có checklist')}</span>}
        {r.photos.length > 0 && more > 0 && <span className="rv-more">+{more}</span>}
      </div>
      <h3>{slotTitle(r)}</h3>
      <div className="muted small">{r.submitter_name} {t('nộp')} {hhmm(r.submitted_at)}, {dateVN(r.date)}</div>
      <div className="muted small">{r.branch_name}</div>
      <div className="badges">
        {r.flagged > 0 && <span className="badge red">{t`${r.flagged} ảnh có cảnh báo`}</span>}
        {r.ai_avg != null && <span className={'badge ' + (r.ai_bad > 0 ? 'yellow' : 'green')}>{r.ai_bad > 0 ? t`AI: ${r.ai_bad} ảnh cần xem` : t`Giống mẫu ${r.ai_avg}%`}</span>}
        {r.timeliness === 'tre' && <span className="badge orange">{t('Nộp trễ')}</span>}
      </div>
      {waiting && <span className="btn primary">{t('Xem và duyệt')}</span>}
    </Link>
  );
}

export default function ReviewQueue() {
  const branch = useBranch();
  const [filter, setFilter] = useState('pending');
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let live = true; // đổi mục nhanh: bỏ kết quả của mục cũ về trễ
    setRows(null);
    setErr('');
    api('/reviews?status=' + filter + (branch.id ? '&branch_id=' + branch.id : ''))
      .then((d) => live && setRows(d.submissions))
      .catch((e) => live && setErr(e.message));
    return () => { live = false; };
  }, [filter, branch.id]);

  return (
    <>
      <ReportTabs />
      <div className="branch-row"><BranchPicker branch={branch} /></div>
      <div className="days filter-row">
        {FILTERS.map(([k, label]) => (
          <button key={k} className={'chip' + (filter === k ? ' on' : '')} aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {label}{k === filter && rows ? ` (${rows.length})` : ''}
          </button>
        ))}
      </div>
      {err && <div className="error">{err}</div>}
      {!rows && !err && <div className="muted">{t('Đang tải…')}</div>}
      {rows?.length === 0 && (
        <div className="card empty-page">
          <div className="empty-icon"><Icon name="check2-circle" /></div>
          {FILTERS.find(([k]) => k === filter)[2]}
        </div>
      )}
      {rows?.length > 0 && <div className="rv-grid">{rows.map((r) => <ReviewCard key={r.id} r={r} waiting={filter === 'pending'} />)}</div>}
    </>
  );
}
