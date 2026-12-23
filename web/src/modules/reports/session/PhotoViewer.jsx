// Xem ảnh khổ lớn: chuyển qua lại giữa ảnh mẫu và ảnh nộp để so
import { useEffect, useState } from 'react';
import { Icon } from '../../../core/Icon.jsx';
import { t } from '../../../core/lang/index.js';

export default function PhotoViewer({ item, start, onClose }) {
  const [side, setSide] = useState(start);
  const src = { sample: item.sample_url, photo: item.photo?.url };
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && src.sample) setSide('sample');
      if (e.key === 'ArrowRight' && src.photo) setSide('photo');
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={item.title} onClick={onClose}>
      <header onClick={(e) => e.stopPropagation()}>
        <b className="grow">{item.title}</b>
        <button className="round-btn" onClick={onClose} aria-label={t('Đóng')} autoFocus><Icon name="x-lg" /></button>
      </header>
      {/* Máy tính: hai ảnh cạnh nhau. Điện thoại: một ảnh, bấm nút dưới để đổi */}
      <div className="viewer-imgs" data-side={side}>
        {src.sample && <figure className="sample"><img src={src.sample} alt={t('Ảnh mẫu')} /><figcaption>{t('Ảnh mẫu')}</figcaption></figure>}
        {src.photo && <figure className="photo"><img src={src.photo} alt={t('Ảnh nộp')} /><figcaption>{t('Ảnh nộp')}</figcaption></figure>}
      </div>
      {src.sample && src.photo && (
        <div className="switch only-phone" onClick={(e) => e.stopPropagation()}>
          <button type="button" aria-pressed={side === 'sample'} onClick={() => setSide('sample')}>{t('Ảnh mẫu')}</button>
          <button type="button" aria-pressed={side === 'photo'} onClick={() => setSide('photo')}>{t('Ảnh nộp')}</button>
        </div>
      )}
    </div>
  );
}
