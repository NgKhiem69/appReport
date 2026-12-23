// Danh sách khung báo cáo của 1 ngày, gom theo ca
import { Link } from 'react-router-dom';
import { hhmm } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { SHIFTS, TONE_BADGE, slotParts, slotTone } from './state.js';
import { t } from '../../core/lang/index.js';

function Row({ s, showBranch }) {
  const { group, moment } = slotParts(s);
  const [tone, label] = slotTone(s);
  const sub = [moment, showBranch && s.branch_name, s.submitter_name && s.sub_status !== 'draft' && t`${s.submitter_name} nộp ${hhmm(s.submitted_at)}`];
  return (
    <Link to={'/bao-cao?s=' + s.code} className="ses-row">
      <time>{hhmm(s.opens_at)}</time>
      <span className="grow"><b>{group}</b><small>{sub.filter(Boolean).join(' · ')}</small></span>
      <span className="ses-row-tags">
        <span className={'badge ' + (s.sub_status === 'rejected' ? 'red' : TONE_BADGE[tone])}>{label}</span>
        {s.timeliness === 'tre' && <span className="badge orange">{t('Nộp trễ')}</span>}
        {s.flagged > 0 && <span className="badge red" title={t`${s.flagged} ảnh có cảnh báo`}><Icon name="exclamation-triangle-fill" /> {s.flagged}</span>}
      </span>
      <Icon name="chevron-right" />
    </Link>
  );
}

export default function SessionList({ sessions }) {
  const showBranch = new Set(sessions.map((s) => s.branch_id)).size > 1;
  const shifts = SHIFTS.map((name, i) => [name, sessions.filter((s) => slotParts(s).shift === i)]).filter(([, list]) => list.length);
  return (
    <div className="shift-lists">
      {shifts.map(([name, list]) => (
        <section key={name}>
          <h2 className="section">{t('Ca')} {name} <small>{list.filter((s) => s.sub_status === 'approved').length}/{list.length} {t('đạt')}</small></h2>
          <div className="card ses-rows">{list.map((s) => <Row key={s.id} s={s} showBranch={showBranch} />)}</div>
        </section>
      ))}
    </div>
  );
}
