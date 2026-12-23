// Danh sách sai sót app tìm thấy + nhận xét của AI. Dùng cho sổ tồn và chốt ca
import { Icon } from '../../core/Icon.jsx';
import { t, ts } from '../../core/lang/index.js';

export default function IssueList({ issues, title, ai, aiStatus, foot, okText }) {
  if (!issues?.length && !ai) return <div className="issues good"><Icon name="shield-check" /> {okText}</div>;
  const errs = issues.filter((i) => i.level === 'error');
  const sorted = [...errs, ...issues.filter((i) => i.level !== 'error')];
  return (
    <div className={'issues ' + (errs.length ? 'bad' : 'warn')}>
      <b>{errs.length ? title || t`${errs.length} chỗ sai` : t('Cần xem lại')}</b>
      <ul>
        {sorted.map((i) => (
          <li key={i.text} className={i.level === 'error' ? '' : 'w'}><Icon name={i.level === 'error' ? 'x-circle-fill' : 'exclamation-triangle-fill'} /> <span>{ts(i.text)}</span></li>
        ))}
      </ul>
      {aiStatus === 'pending' && <div className="ai-note muted"><Icon name="robot" /> {t('AI đang phân tích…')}</div>}
      {ai && (
        <div className="ai-note">
          <Icon name="robot" /> <b>{t('AI nhận xét:')}</b> {ai.summary}
          {ai.causes?.length > 0 && <ul>{ai.causes.map((c) => <li key={c}>{c}</li>)}</ul>}
        </div>
      )}
      {foot && <small>{foot}</small>}
    </div>
  );
}
