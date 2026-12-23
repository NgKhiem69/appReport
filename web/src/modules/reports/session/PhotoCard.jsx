// 1 ảnh phải chụp: ảnh mẫu bên cạnh ảnh nộp. Chạm ô trống để chụp, chạm ảnh để xem lớn
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../core/Icon.jsx';
import AiBox from './AiBox.jsx';
import { t } from '../../../core/lang/index.js';

export default function PhotoCard({ item, canEdit, canJudge, verdict, setVerdict, onUpload, onView, aiEnabled }) {
  const input = useRef(null);
  const [preview, setPreview] = useState(''); // ảnh vừa chọn, hiện ngay trong lúc đang tải lên
  const [err, setErr] = useState('');
  const p = item.photo;
  const mark = verdict ?? p?.manager_verdict;
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // chọn lại đúng ảnh cũ vẫn được tính là chọn
    if (!file) return;
    setErr('');
    setPreview(URL.createObjectURL(file));
    try {
      await onUpload(item.id, file);
    } catch (x) {
      setErr(x.message);
    } finally {
      setPreview('');
    }
  };
  const open = () => input.current?.click();

  return (
    <article className={'card photo-card' + (p?.url ? ' has-photo' : '')}>
      <div className="photo-head">
        <h3 className="grow">{item.title}</h3>
        {mark && <span className={'badge ' + (mark === 'dat' ? 'green' : 'red')}>{mark === 'dat' ? t('Đạt') : t('Không đạt')}</span>}
      </div>
      {item.criteria && <p className="muted small">{item.criteria}</p>}

      <div className="photo-pair">
        <figure>
          {item.sample_url ? (
            <button type="button" onClick={() => onView(item, 'sample')} aria-label={t`Xem ảnh mẫu ${item.title}`}><img src={item.sample_url} alt="" /></button>
          ) : (
            <div className="photo-none">{t('Chưa có ảnh mẫu')}</div>
          )}
          <figcaption>{t('Ảnh mẫu')}</figcaption>
        </figure>
        <figure>
          {preview ? (
            <div className="photo-busy"><img src={preview} alt="" /><span>{t('Đang tải lên…')}</span></div>
          ) : p?.url ? (
            <button type="button" onClick={() => onView(item, 'photo')} aria-label={t`Xem ảnh nộp ${item.title}`}><img src={p.url} alt="" /></button>
          ) : canEdit ? (
            <button type="button" className="photo-add" onClick={open}><Icon name="camera-fill" /> {t('Chụp hoặc chọn ảnh')}</button>
          ) : (
            <div className="photo-none">{p?.deleted ? t('Ảnh đã tự xóa sau thời gian lưu') : t('Không có ảnh')}</div>
          )}
          <figcaption>
            {t('Ảnh nộp')}
            {canEdit && p?.url && !preview && <button type="button" className="link" onClick={open}><Icon name="arrow-repeat" /> {t('Đổi ảnh')}</button>}
          </figcaption>
        </figure>
      </div>

      {/* Không ép mở camera: nhân viên chọn ảnh đã chụp bằng app Timemark */}
      {canEdit && <input ref={input} type="file" accept="image/*" hidden onChange={pick} />}
      {err && <div className="error">{err}</div>}
      <AiBox photo={p} aiEnabled={aiEnabled} />

      {canJudge && p && (
        <div className="switch judge">
          <button type="button" aria-pressed={mark === 'khong_dat'} className="bad" onClick={() => setVerdict(p.id, 'khong_dat')}>{t('Không đạt')}</button>
          <button type="button" aria-pressed={mark === 'dat'} onClick={() => setVerdict(p.id, 'dat')}>{t('Đạt')}</button>
        </div>
      )}
    </article>
  );
}
