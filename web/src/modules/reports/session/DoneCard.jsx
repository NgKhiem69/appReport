// Màn hình sau khi gửi hoặc duyệt xong: báo kết quả và dẫn sang việc kế tiếp
import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { api } from '../../../core/api.js';
import { Icon } from '../../../core/Icon.jsx';
import { needsPhotos, slotTitle } from '../state.js';
import { t } from '../../../core/lang/index.js';

export default function DoneCard({ kind, code }) {
  const { data } = useOutletContext();
  const [queue, setQueue] = useState([]);
  const review = kind !== 'sent';
  useEffect(() => {
    if (review) api('/reviews?status=pending').then((d) => setQueue(d.submissions)).catch(() => {});
  }, [review]);

  const next = (review ? queue : (data?.sessions || []).filter(needsPhotos)).find((x) => x.code !== code);
  const [title, text] = {
    sent: [t('Đã gửi báo cáo'), t('Quản lý sẽ duyệt. Kết quả hiện ở chuông thông báo.')],
    approved: [t('Đã duyệt: Đạt'), t('Nhân viên đã được báo kết quả.')],
    rejected: [t('Đã báo chụp lại'), t('Nhân viên nhận được lý do của bạn.')],
  }[kind];
  return (
    <div className="card done-card" role="status">
      <span className={'done-mark' + (kind === 'rejected' ? ' bad' : '')}><Icon name={kind === 'rejected' ? 'arrow-repeat' : 'check-lg'} /></span>
      <h2>{title}</h2>
      <p className="muted">{text}</p>
      {next && <Link replace className="btn primary" to={'/bao-cao?s=' + next.code}>{review ? t('Duyệt tiếp') : t('Gửi tiếp')}: {slotTitle(next)}</Link>}
      <Link className="btn ghost" to={review ? '/duyet' : '/'}>{review ? t('Về danh sách duyệt') : t('Về trang chủ')}</Link>
    </div>
  );
}
