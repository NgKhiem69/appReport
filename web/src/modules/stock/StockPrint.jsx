// Bản in / PDF của 1 sổ tồn (giống sổ giấy)
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, dateVN, hhmm } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { fmt } from './calc.js';
import { t } from '../../core/lang/index.js';
import './print.css';

const STATUS = { draft: t('Chưa gửi'), submitted: t('Đã gửi'), confirmed: t('Quản lý đã xác nhận') };
const back = (s) => `/${s.book === 'bar' ? 'so-ton-bar' : 'so-ton-quay'}?s=${s.code}`;

/** Trang sổ tồn dạng giấy (giống sổ của quán): xem, in, tải PDF */
export default function StockPrint() {
  const { code } = useParams();
  const [s, setS] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const paper = useRef(null);

  useEffect(() => {
    api('/stock/sheets/' + code).then((d) => setS(d.sheet)).catch((e) => setErr(e.message));
  }, [code]);

  // Chụp trang sổ thành ảnh PNG
  const snapshot = async () => {
    const { default: html2canvas } = await import('html2canvas');
    const canvas = await html2canvas(paper.current, { scale: 2, backgroundColor: '#ffffff' });
    return new Promise((ok) => canvas.toBlob(ok, 'image/png'));
  };
  const fileName = (ext) => `${s.book === 'bar' ? 'so-ton-bar' : 'so-ton-quay'}-${s.date}.${ext}`;

  /** Sao chép ảnh sổ để dán vào Zalo / tin nhắn. Máy không cho chép ảnh thì mở chia sẻ, hoặc tải ảnh về. */
  const copyImage = async () => {
    setBusy('img');
    setMsg('');
    try {
      const blob = await snapshot();
      if (navigator.clipboard && window.ClipboardItem) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          setMsg(t('Đã sao chép ảnh – dán (Ctrl+V, hoặc giữ ô nhập → Dán) vào Zalo hoặc tin nhắn.'));
          return;
        } catch {
          /* thử cách khác */
        }
      }
      const file = new File([blob], fileName('png'), { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: file.name });
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      a.click();
      setMsg(t('Máy không cho sao chép ảnh – đã tải ảnh về.'));
    } catch (e) {
      if (e.name !== 'AbortError') setErr(t('Không tạo được ảnh: ') + e.message);
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    setBusy('pdf');
    try {
      const { default: html2pdf } = await import('html2pdf.js');
      await html2pdf()
        .set({
          margin: [8, 8, 10, 8],
          filename: fileName('pdf'),
          image: { type: 'jpeg', quality: 0.95 },
          html2canvas: { scale: 2, backgroundColor: '#ffffff' },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
          pagebreak: { mode: ['css', 'legacy'], avoid: 'tr' },
        })
        .from(paper.current)
        .save();
    } catch (e) {
      setErr(t('Không tạo được PDF: ') + e.message);
    } finally {
      setBusy(false);
    }
  };

  if (err) return <div className="print-page"><div className="error">{err}</div></div>;
  if (!s) return <div className="print-page muted">{t('Đang tải…')}</div>;

  // Đánh số + gộp ô nhóm như sổ giấy
  const rows = [];
  s.lines.forEach((l, i) => {
    const grp = l.grp || 'Khác';
    const first = i === 0 || (s.lines[i - 1].grp || 'Khác') !== grp;
    const span = first ? s.lines.slice(i).findIndex((x) => (x.grp || 'Khác') !== grp) : 0;
    rows.push({ ...l, stt: i + 1, grp, span: first ? (span === -1 ? s.lines.length - i : span) : 0 });
  });
  const errs = s.issues.filter((x) => x.level === 'error');

  return (
    <div className="print-page">
      <div className="print-bar no-print">
        <Link className="btn ghost" to={back(s)}><Icon name="arrow-left" /> {t('Quay lại sổ')}</Link>
        <button className="btn primary" onClick={download} disabled={busy}><Icon name="download" /> {busy === 'pdf' ? t('Đang tạo PDF…') : t('Tải PDF')}</button>
        <button className="btn ghost" onClick={copyImage} disabled={busy}><Icon name="copy" /> {busy === 'img' ? t('Đang tạo ảnh…') : t('Sao chép ảnh')}</button>
        <button className="btn ghost" onClick={() => window.print()}><Icon name="printer" /> {t('In')}</button>
      </div>

      {msg && <div className="print-bar no-print ok-msg">{msg}</div>}
      <div className="paper" ref={paper}>
        <h1>{s.book === 'bar' ? 'SỔ TỒN KHO - BAR' : 'SỔ TỒN KHO - QUẦY'} THEO NGÀY</h1>
        <div className="paper-head">
          <div>Ngày: <b>{dateVN(s.date)}</b></div>
          <div>Chi nhánh: <b>{s.branch_name}</b></div>
          <div>Người kiểm: <b>{s.user_name || '—'}</b>{s.submitted_at ? ` (gửi ${hhmm(s.submitted_at)})` : ''}</div>
          <div>Trạng thái: <b>{STATUS[s.status]}</b>{s.confirmer_name ? ` – ${s.confirmer_name}` : ''}</div>
        </div>
        <table>
          <thead>
            <tr>
              <th className="c-stt">STT</th>
              <th className="c-grp">Nhóm</th>
              <th>Tên nguyên vật liệu</th>
              <th className="c-brand">Tên hãng</th>
              <th className="c-n">Tồn đầu</th>
              <th className="c-n">Nhập</th>
              <th className="c-n">Xuất</th>
              <th className="c-n">Tồn cuối</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => {
              const bad = errs.some((x) => x.item_id === l.item_id);
              return (
                <tr key={l.item_id} className={bad ? 'bad' : ''}>
                  <td className="c-stt">{l.stt}</td>
                  {l.span > 0 && <td className="c-grp" rowSpan={l.span}>{l.grp}</td>}
                  <td>{l.name}</td>
                  <td className="c-brand">{l.brand || ''}</td>
                  <td className="c-n">{l.opening == null ? '' : fmt(l.opening)}</td>
                  <td className="c-n">{l.imported ? fmt(l.imported) : ''}</td>
                  <td className="c-n">{l.exported ? fmt(l.exported) : ''}</td>
                  <td className="c-n"><b>{l.closing == null ? '' : fmt(l.closing)}</b></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {s.note && <p className="paper-note">Ghi chú: {s.note}</p>}
        {s.issues.length > 0 && (
          <div className="paper-box">
            <b>Sai sót / cần xem ({s.issues.length})</b>
            <ul>{s.issues.map((x) => <li key={x.text}>{x.text}</li>)}</ul>
          </div>
        )}
        {s.confirm_note && <p className="paper-note">Quản lý ghi: {s.confirm_note}</p>}
        {s.changes?.length > 0 && (
          <div className="paper-box">
            <b>Lịch sử sửa</b>
            <ul>
              {s.changes.map((c, i) => (
                <li key={i}>
                  {hhmm(c.created_at)} {dateVN(c.created_at.slice(0, 10)).slice(0, 5)} – {c.is_manager && !/^quản lý/i.test(c.user_name) ? 'Quản lý ' : ''}{c.user_name}:{' '}
                  {c.changes.filter((x) => x.field !== 'exported').map((x) => `${x.name} ${x.label} ${fmt(x.from)} → ${fmt(x.to)}`).join('; ')}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
