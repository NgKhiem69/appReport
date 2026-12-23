// Checklist nhân viên tích khi nộp báo cáo + ô ghi sự cố
import { useEffect, useRef, useState } from 'react';
import { api } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import { t } from '../../../core/lang/index.js';

/**
 * Checklist khi nộp báo cáo: tích mục đã làm + ghi sự cố.
 * Mỗi lần tích tự lưu (tải lại trang không mất). Mục chưa tích sẽ báo quản lý khi gửi.
 * value = { checklist, incident }, onChange(value mới)
 */
export default function ChecklistCard({ code, value, onChange, canEdit }) {
  const { checklist, incident } = value;
  const [text, setText] = useState(incident || '');
  const [err, setErr] = useState('');
  const timer = useRef(null);
  useEffect(() => setText(incident || ''), [incident]);
  if (!checklist.length) return null;
  const done = checklist.filter((c) => c.done).length;

  const save = (list, inc) => {
    setErr('');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      api(`/sessions/${code}/checklist`, { method: 'PUT', body: { done: list.filter((c) => c.done).map((c) => c.id), incident: inc } }).catch((e) =>
        setErr(t('Chưa lưu được: ') + e.message),
      );
    }, 400);
  };
  const toggle = (id) => {
    const list = checklist.map((c) => (c.id === id ? { ...c, done: !c.done } : c));
    onChange({ checklist: list, incident: text });
    save(list, text);
  };
  const allOn = () => {
    const list = checklist.map((c) => ({ ...c, done: true }));
    onChange({ checklist: list, incident: text });
    save(list, text);
  };

  return (
    <div className="card ck-card">
      <div className="ck-head">
        <div className="grow">
          <b>{canEdit ? t('Checklist – tích mục đã làm') : 'Checklist'}</b>
          {canEdit && <div className="muted small">{t('Mục chưa tích sẽ báo quản lý.')}</div>}
        </div>
        <span className={'ck-count' + (done === checklist.length ? ' full' : '')}>{done}/{checklist.length}</span>
      </div>
      <div className="ck-list">
        {checklist.map((c) =>
          canEdit ? (
            <label key={c.id} className={'ck-row' + (c.done ? ' on' : '')}>
              <input type="checkbox" checked={c.done} onChange={() => toggle(c.id)} />
              <span>{c.text}</span>
            </label>
          ) : (
            <div key={c.id} className={'ck-row ro' + (c.done ? ' on' : ' miss')}>
              <Icon name={c.done ? 'check-square-fill' : 'x-square'} />
              <span>{c.text}</span>
            </div>
          ),
        )}
      </div>
      {canEdit && done < checklist.length && (
        <button type="button" className="link" onClick={allOn}>{t('Tích tất cả')}</button>
      )}
      {canEdit ? (
        <>
          <label className="small ck-label">{t('Sự cố (nếu có)')}</label>
          <textarea
            value={text}
            placeholder={t('Vd: vòi lavabo rò nước, hết giấy dự trữ… Không có thì để trống')}
            onChange={(e) => {
              setText(e.target.value);
              onChange({ checklist, incident: e.target.value });
              save(checklist, e.target.value);
            }}
          />
        </>
      ) : (
        incident && (
          <div className="ck-incident"><Icon name="exclamation-triangle" /> {t('Sự cố:')} {incident}</div>
        )
      )}
      {err && <div className="error small">{err}</div>}
    </div>
  );
}
