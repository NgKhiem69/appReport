// Trang 1 báo cáo (/bao-cao?s=mã). Nhân viên: chụp ảnh, tích checklist, gửi. Quản lý: so ảnh, duyệt
import { useCallback, useEffect, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { api } from '../../core/api.js';
import { useAuth, isManager } from '../../core/App.jsx';
import SessionHead from './session/SessionHead.jsx';
import PhotoCard from './session/PhotoCard.jsx';
import PhotoViewer from './session/PhotoViewer.jsx';
import ChecklistCard from './session/ChecklistCard.jsx';
import ReviewBar from './session/ReviewBar.jsx';
import DoneCard from './session/DoneCard.jsx';
import ZaloPanel from './session/ZaloPanel.jsx';
import { t } from '../../core/lang/index.js';
import './session/session.css';

export default function Session() {
  const [params] = useSearchParams();
  const code = params.get('s');
  if (!code) return <div className="error">{t('Thiếu mã báo cáo trong đường link.')}</div>;
  return <SessionPage key={code} code={code} />; // đổi sang báo cáo khác thì bắt đầu lại từ đầu
}

function SessionPage({ code }) {
  const { user } = useAuth();
  const { reload } = useOutletContext();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [ck, setCk] = useState({ checklist: [], incident: '' });
  const [verdicts, setVerdicts] = useState({}); // { idẢnh: 'dat' | 'khong_dat' } quản lý vừa chọn, chưa lưu
  const [viewing, setViewing] = useState(null); // { item, side }
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(''); // 'sent' | 'approved' | 'rejected'

  const load = useCallback(async () => {
    try {
      const d = await api('/sessions/' + code);
      setData(d);
      return d;
    } catch (e) {
      setErr(e.message);
    }
  }, [code]);
  useEffect(() => {
    load().then((d) => d && setCk({ checklist: d.checklist || [], incident: d.incident || '' }));
  }, [load]);

  // Tự làm mới khi AI còn đang chấm
  const waitingAi = data?.items.some((i) => i.photo?.ai_status === 'pending');
  useEffect(() => {
    if (!waitingAi) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [waitingAi, load]);

  if (!data) return err ? <div className="error">{err}</div> : <div className="muted">{t('Đang tải…')}</div>;
  if (done) return <DoneCard kind={done} code={code} />;

  const { session: s, items, submission: sub, can_edit: canEdit, can_review: canReview, ai_enabled: aiEnabled } = data;
  const judging = canReview && !canEdit;
  const empty = !items.length && !ck.checklist.length;
  const missing = items.filter((i) => !i.photo?.url).length;
  const undone = ck.checklist.filter((c) => !c.done).length;

  const run = async (kind, send) => {
    setBusy(true);
    setErr('');
    try {
      await send();
      setDone(kind);
      window.scrollTo(0, 0);
      reload(); // cập nhật số đỏ trên nút máy ảnh
    } catch (e) {
      setErr(e.message);
      load();
    } finally {
      setBusy(false);
    }
  };
  const upload = async (itemId, file) => {
    const form = new FormData();
    form.append('photo', file);
    await api(`/sessions/${code}/items/${itemId}/photo`, { method: 'POST', form });
    await load();
  };
  const submit = () =>
    run('sent', () =>
      api(`/sessions/${code}/submit`, { method: 'POST', body: { done: ck.checklist.filter((c) => c.done).map((c) => c.id), incident: ck.incident } }),
    );
  const review = (status, note) => run(status, () => api('/reviews/' + sub.id, { method: 'POST', body: { status, note, photos: verdicts } }));
  const useAi = () =>
    setVerdicts(Object.fromEntries(items.filter((i) => i.photo?.ai_verdict).map((i) => [i.photo.id, i.photo.ai_verdict === 'dat' ? 'dat' : 'khong_dat'])));
  const badTitles = items.filter((i) => i.photo && (verdicts[i.photo.id] ?? i.photo.manager_verdict) === 'khong_dat').map((i) => i.title);

  return (
    <div className="ses">
      <SessionHead s={s} sub={sub} canEdit={canEdit} />
      {empty && <div className="card muted">{t('Khung này chưa có ảnh nào phải chụp. Quản lý thêm ở trang Khung & ảnh mẫu.')}</div>}

      <div className="ses-photos">
        {items.map((it) => (
          <PhotoCard
            key={it.id}
            item={it}
            canEdit={canEdit}
            canJudge={judging}
            verdict={it.photo && verdicts[it.photo.id]}
            setVerdict={(id, v) => setVerdicts((x) => ({ ...x, [id]: v }))}
            onUpload={upload}
            onView={(item, side) => setViewing({ item, side })}
            aiEnabled={aiEnabled}
          />
        ))}
      </div>

      <aside className="ses-side">
        <ChecklistCard code={code} value={ck} onChange={setCk} canEdit={canEdit} />
        {isManager(user) && <ZaloPanel code={s.code} notifiedAt={s.notified_at} />}
        {err && <div className="error">{err}</div>}
        {canEdit && !empty && (
          <div className="card sticky-actions ses-actions">
            <div className="ses-steps">
              {items.length > 0 && <Step done={!missing} text={missing ? t`Còn ${missing} ảnh` : t('Đủ ảnh')} />}
              {ck.checklist.length > 0 && <Step done={!undone} text={undone ? t`${undone} việc chưa tích` : t('Xong checklist')} />}
            </div>
            <button className="btn primary block" disabled={busy || missing > 0} onClick={submit}>{busy ? t('Đang gửi…') : t('Gửi báo cáo')}</button>
          </div>
        )}
        {judging && (
          <ReviewBar decided={sub.status !== 'pending'} badTitles={badTitles} aiReady={items.some((i) => i.photo?.ai_verdict)} onUseAi={useAi} busy={busy} onReview={review} />
        )}
      </aside>
      {viewing && <PhotoViewer item={viewing.item} start={viewing.side} onClose={() => setViewing(null)} />}
    </div>
  );
}

const Step = ({ done, text }) => <span className={done ? 'on' : ''}><i className={'bi bi-' + (done ? 'check-circle-fill' : 'circle')} /> {text}</span>;
