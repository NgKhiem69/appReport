// 1 câu AI chưa trả lời được: quản lý trả lời (gửi về hộp chat hoặc Zalo của người hỏi), có thể lưu thành kiến thức
import { useState } from 'react';
import { api, dateVN, hhmm } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { Field, Toggle, useSave } from '../../core/Form.jsx';
import { t } from '../../core/lang/index.js';

const when = (iso) => `${hhmm(iso)} ${dateVN(iso.slice(0, 10)).slice(0, 5)}`;

export default function Escalation({ question: q, onDone }) {
  const [text, setText] = useState('');
  const [keep, setKeep] = useState(true);
  const [title, setTitle] = useState(q.text.slice(0, 60));
  const { busy, err, run } = useSave();
  const send = () =>
    run(async () => {
      const r = await api(`/assistant/escalations/${q.id}/answer`, { method: 'POST', body: { text, save_title: keep ? title : '' } });
      onDone(r.items);
    });
  return (
    <article className="card ask">
      <span className="muted">{q.user_name}, {q.branch_name}, {when(q.created_at)}{q.channel === 'zalo' && t(', hỏi qua Zalo')}</span>
      <h3>{q.text}</h3>
      <Field label={t('Trả lời')}><textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <Toggle on={keep} onChange={setKeep}>{t('Lưu lại để AI tự trả lời lần sau')}</Toggle>
      {keep && <Field label={t('Tiêu đề khi lưu')}><input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></Field>}
      {err && <div className="error">{err}</div>}
      <button className="btn primary" disabled={busy || !text.trim() || (keep && !title.trim())} onClick={send}>
        <Icon name="send" /> {busy ? t('Đang gửi…') : q.channel === 'zalo' ? t('Trả lời, gửi cả Zalo') : t('Trả lời')}
      </button>
    </article>
  );
}
