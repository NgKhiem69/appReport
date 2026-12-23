// Lịch sử sửa sổ sau khi gửi: ai sửa, lúc nào, số nào đổi thành số nào
import { dateVN, hhmm } from '../../core/api.js';
import { fmt } from './calc.js';
import { t, ts } from '../../core/lang/index.js';

export default function ChangeLog({ changes }) {
  if (!changes?.length) return null;
  return (
    <details className="card change-log">
      <summary><b>{t('Lịch sử sửa (')}{changes.length})</b></summary>
      {changes.map((c, i) => (
        <div key={i} className="change">
          <div className="muted small">{hhmm(c.created_at)} {dateVN(c.created_at.slice(0, 10)).slice(0, 5)} · <b>{c.is_manager && !/^quản lý/i.test(c.user_name) ? t('Quản lý ') : ''}{c.user_name}</b></div>
          <ul>
            {c.changes.filter((x) => x.field !== 'exported').map((x, j) => <li key={j}>{x.name}: {ts(x.label)} <s>{fmt(x.from)}</s> → <b>{fmt(x.to)}</b></li>)}
          </ul>
        </div>
      ))}
    </details>
  );
}
