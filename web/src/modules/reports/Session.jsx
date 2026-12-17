// Trang 1 phiên báo cáo (/bao-cao?s=mã): nộp ảnh, tích checklist, gửi; quản lý xem kết quả
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { api, ROLE_LABEL, hhmm, dateVN } from '../../core/api.js';
import { StatusBadges } from './SessionList.jsx';
import { useAuth, isManager } from '../../core/App.jsx';
import { Icon, ERR, Msg } from '../../core/Icon.jsx';
import ItemCard from './session/ItemCard.jsx';
import ZaloPanel from './session/ZaloPanel.jsx';
import ChecklistCard from './session/ChecklistCard.jsx';

export default function Session() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const code = params.get('s');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [verdicts, setVerdicts] = useState({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState('');
  const [ck, setCk] = useState({ checklist: [], incident: '' });

  const load = useCallback(() => {
    if (!code) return;
    return api('/sessions/' + code)
      .then((d) => {
        setData(d);
        setCk({ checklist: d.checklist || [], incident: d.incident || '' });
        setErr('');
      })
      .catch((e) => setErr(e.message));
  }, [code]);

  useEffect(() => {
    load();
  }, [load]);

  // Tự làm mới khi AI còn đang chấm
  const pendingAi = data?.items.some((i) => i.photo?.ai_status === 'pending');
  useEffect(() => {
    if (!pendingAi) return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [pendingAi, load]);

  useEffect(() => {
    if (data?.session.link) QRCode.toDataURL(data.session.link, { margin: 1, width: 220 }).then(setQr);
  }, [data?.session.link]);

  if (!code) return <div className="error">Thiếu mã báo cáo trong đường link.</div>;
  if (err && !data) return <div className="error">{err}</div>;
  if (!data) return <div className="muted">Đang tải…</div>;

  const { session: s, items, submission: sub, can_edit, can_review, ai_enabled } = data;
  const uploaded = items.filter((i) => i.photo?.url).length;

  const upload = async (itemId, file) => {
    const form = new FormData();
    form.append('photo', file);
    await api(`/sessions/${code}/items/${itemId}/photo`, { method: 'POST', form });
    await load();
  };

  const submit = async () => {
    setBusy(true);
    setMsg('');
    try {
      await api(`/sessions/${code}/submit`, {
        method: 'POST',
        body: { done: ck.checklist.filter((c) => c.done).map((c) => c.id), incident: ck.incident },
      });
      setMsg('Đã gửi báo cáo, chờ quản lý duyệt.');
      await load();
    } catch (e) {
      setMsg(ERR + e.message);
    } finally {
      setBusy(false);
    }
  };

  const review = async (status) => {
    setBusy(true);
    setMsg('');
    try {
      await api(`/reviews/${sub.id}`, { method: 'POST', body: { status, note, photos: verdicts } });
      setMsg(status === 'approved' ? 'Đã duyệt: Đạt.' : 'Đã đánh dấu Không đạt.');
      setVerdicts({});
      await load();
    } catch (e) {
      setMsg(ERR + e.message);
    } finally {
      setBusy(false);
    }
  };

  const fillFromAi = () => {
    const v = {};
    for (const i of items) if (i.photo?.ai_verdict) v[i.photo.id] = i.photo.ai_verdict === 'dat' ? 'dat' : 'khong_dat';
    setVerdicts(v);
  };

  return (
    <>
      <Link to="/danh-sach" className="back">
        <Icon name="chevron-left" /> Danh sách báo cáo
      </Link>
      <div className="card head-card">
        <div className="grow">
          <h2>{s.slot_name}</h2>
          <div className="muted">
            {s.branch_name} · {dateVN(s.date)} · khung {hhmm(s.opens_at)} · hạn {hhmm(s.deadline_at)} · nhận đến {hhmm(s.closes_at)}
          </div>
          <div className="muted">
            Vai trò: {ROLE_LABEL[s.role]}
            {sub?.submitter_name && ` · Phụ trách: ${sub.submitter_name}`}
            {sub?.submitted_at && ` · nộp lúc ${hhmm(sub.submitted_at)}`}
          </div>
          <StatusBadges state={s.state} subStatus={sub?.status} timeliness={sub?.timeliness} />
          {sub?.reviewed_at && (
            <div className="muted small">
              Duyệt bởi {sub.reviewer_name} lúc {hhmm(sub.reviewed_at)}
              {sub.review_note && ` – "${sub.review_note}"`}
            </div>
          )}
          {s.state === 'het_gio' && (!sub || sub.status === 'draft') && <div className="text-red">Khung này đã hết giờ nhận báo cáo.</div>}
          {s.state === 'chua_mo' && <div className="text-orange">Khung chưa mở, quay lại lúc {hhmm(s.opens_at)}.</div>}
          {sub?.status === 'rejected' && can_edit && <div className="text-orange">Báo cáo không đạt – hãy chụp lại và gửi lại.</div>}
        </div>
        {qr && (
          <div className="qr">
            <img src={qr} alt="QR" />
            <small className="muted">Quét để mở form</small>
          </div>
        )}
      </div>

      {!items.length && !ck.checklist.length && <div className="card muted">Khung này chưa có hạng mục nào. Quản lý cần thêm trong “Khung & ảnh mẫu”.</div>}

      {items.map((it, i) => (
        <ItemCard
          key={it.id}
          idx={i + 1}
          item={it}
          canEdit={can_edit}
          canReview={can_review}
          verdict={it.photo ? verdicts[it.photo.id] : undefined}
          setVerdict={(pid, v) => setVerdicts((x) => ({ ...x, [pid]: v }))}
          onUpload={upload}
          aiEnabled={ai_enabled}
        />
      ))}

      <ChecklistCard code={code} value={ck} onChange={setCk} canEdit={can_edit} />

      <Msg text={msg} />

      {can_edit && (items.length > 0 || ck.checklist.length > 0) && (
        <div className="card sticky-actions">
          <span className="muted">
            {[items.length ? `Đã có ${uploaded}/${items.length} ảnh` : '', ck.checklist.length ? `tích ${ck.checklist.filter((c) => c.done).length}/${ck.checklist.length} mục` : '']
              .filter(Boolean)
              .join(' · ')}
          </span>
          <button className="btn primary" disabled={busy || uploaded < items.length} onClick={submit}>
            {busy ? 'Đang gửi…' : 'Gửi báo cáo'}
          </button>
        </div>
      )}

      {isManager(user) && <ZaloPanel code={s.code} notifiedAt={s.notified_at} />}

      {can_review && (
        <div className="card review-box">
          <b>Quản lý duyệt</b>
          {ai_enabled && (
            <button className="btn small ghost" onClick={fillFromAi}>
              Điền theo gợi ý AI
            </button>
          )}
          <textarea placeholder="Ghi chú / lý do (bắt buộc khi Không đạt)" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="seg">
            <button className="btn primary" disabled={busy} onClick={() => review('approved')}>
              <Icon name="check-lg" /> Đạt
            </button>
            <button className="btn danger" disabled={busy} onClick={() => review('rejected')}>
              <Icon name="x-lg" /> Không đạt
            </button>
          </div>
        </div>
      )}
    </>
  );
}
