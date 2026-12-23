// Thẻ 1 nhóm khung: giờ mở của 4 ca, ảnh phải chụp, checklist. Mỗi phần bấm vào để sửa
import { useState } from 'react';
import { api, ROLE_LABEL } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import GroupSheet from './GroupSheet.jsx';
import PhotoItems from './PhotoItems.jsx';
import ChecklistSheet from './ChecklistSheet.jsx';
import { t, ts } from '../../../core/lang/index.js';

const MOMENTS = [['dau', t('Đầu ca')], ['giua', t('Giữa ca')], ['cuoi', t('Cuối ca')]];
const two = (n) => String(n).padStart(2, '0');

export default function GroupCard({ group: g, reload }) {
  const [sheet, setSheet] = useState(''); // '' | 'group' | 'checklist'
  const [err, setErr] = useState('');
  const moments = MOMENTS.filter(([m]) => g.moments.includes(m));
  const slotAt = (shift, moment) => g.slots.find((s) => s.shift === shift && s.moment === moment);
  const minutes = g.slots[0] ? g.slots[0].deadline_min + g.slots[0].late_min : 15;

  const turnOff = async () => {
    if (!confirm(t`Tắt khung "${g.name}" (cả ${g.slots.length} khung)? Báo cáo cũ vẫn được giữ.`)) return;
    try {
      await api('/slot-groups/' + g.key, { method: 'DELETE' });
      reload();
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <article className="card slot-card">
      <header>
        <div className="grow">
          <h3>{ts(g.name)}</h3>
          <span className="muted">{ROLE_LABEL[g.role]}, {t`${g.slots.length} khung mỗi ngày`}</span>
        </div>
        <button className="icon-btn soft" aria-label={t('Sửa khung ') + g.name} onClick={() => setSheet('group')}><Icon name="pencil" /></button>
        <button className="icon-btn soft danger" aria-label={t('Tắt khung ') + g.name} onClick={turnOff}><Icon name="power" /></button>
      </header>
      {err && <div className="error">{err}</div>}

      <table className="slot-times">
        <thead><tr><th>{t('Ca')}</th>{moments.map(([m, l]) => <th key={m}>{l}</th>)}</tr></thead>
        <tbody>
          {[0, 1, 2, 3].map((n) => (
            <tr key={n}>
              <td>{two(n * 6)}h–{two(n * 6 + 6)}h</td>
              {moments.map(([m]) => <td key={m}>{slotAt(n, m)?.start_time || '–'}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">{t('Mỗi khung nhận ảnh trong')} {minutes} {t('phút kể từ giờ này.')}</p>

      <PhotoItems slotId={g.item_slot_id} items={g.items} sharedCount={g.slots.length} reload={reload} />
      <button className="btn slot-check" onClick={() => setSheet('checklist')}>
        <Icon name="list-check" /> {g.checklist.length ? t`Checklist, ${g.checklist.length} việc` : t('Thêm checklist')}
      </button>

      {sheet === 'group' && (
        <GroupSheet
          group={g}
          onClose={() => setSheet('')}
          onSave={async (v) => {
            await api('/slot-groups/' + g.key, { method: 'PUT', body: v });
            setSheet('');
            reload();
          }}
        />
      )}
      {sheet === 'checklist' && (
        <ChecklistSheet
          title={'Checklist ' + ts(g.name)}
          initial={g.checklist.map((c) => c.text)}
          onClose={() => setSheet('')}
          onSave={async (items) => {
            await api(`/slot-groups/${g.key}/checklist`, { method: 'PUT', body: { items } });
            setSheet('');
            reload();
          }}
        />
      )}
    </article>
  );
}
