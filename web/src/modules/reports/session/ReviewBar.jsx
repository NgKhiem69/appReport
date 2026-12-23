// Quản lý duyệt: Đạt là xong; Không đạt thì ghi lý do (gợi ý sẵn từ các ảnh bị đánh dấu)
import { useState } from 'react';
import { Icon } from '../../../core/Icon.jsx';
import { t } from '../../../core/lang/index.js';

const REASONS = [t('Ảnh mờ hoặc thiếu sáng'), t('Chụp sai khu vực'), t('Chưa dọn sạch'), t('Ảnh không có giờ chụp')];

export default function ReviewBar({ decided, badTitles, aiReady, onUseAi, busy, onReview }) {
  const [open, setOpen] = useState(!decided); // báo cáo đã duyệt rồi thì ẩn, bấm mới mở để đổi kết quả
  const [note, setNote] = useState(null); // null = chưa bấm Không đạt
  if (!open) {
    return <button className="btn ghost ses-actions-link" onClick={() => setOpen(true)}><Icon name="pencil" /> {t('Đổi kết quả duyệt')}</button>;
  }
  const add = (r) => setNote((n) => (n.includes(r) ? n : [n.trim(), r].filter(Boolean).join('. ')));
  return (
    <div className="card sticky-actions ses-actions">
      {note === null ? (
        <>
          {aiReady && <button className="link" onClick={onUseAi}><Icon name="robot" /> {t('Chọn từng ảnh theo gợi ý AI')}</button>}
          <div className="two-btn">
            <button className="btn danger" disabled={busy} onClick={() => setNote(badTitles.length ? t('Chụp lại: ') + badTitles.join(', ') : '')}><Icon name="x-lg" /> {t('Không đạt')}</button>
            <button className="btn primary" disabled={busy} onClick={() => onReview('approved', '')}><Icon name="check-lg" /> {t('Đạt')}</button>
          </div>
          {badTitles.length > 0 && <div className="muted small">{t`${badTitles.length} ảnh đang đánh dấu không đạt.`}</div>}
        </>
      ) : (
        <>
          <b>{t('Vì sao không đạt?')}</b>
          <div className="days">{REASONS.map((r) => <button key={r} type="button" className="chip" onClick={() => add(r)}>{r}</button>)}</div>
          <textarea rows={2} value={note} maxLength={500} autoFocus placeholder={t('Nhân viên sẽ đọc được lý do này')} onChange={(e) => setNote(e.target.value)} />
          <div className="two-btn">
            <button className="btn ghost" onClick={() => setNote(null)}>{t('Quay lại')}</button>
            <button className="btn danger" disabled={busy || !note.trim()} onClick={() => onReview('rejected', note)}>{t('Báo chụp lại')}</button>
          </div>
        </>
      )}
    </div>
  );
}
