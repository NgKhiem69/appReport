// 1 hạng mục ảnh: ảnh mẫu bên cạnh ảnh nộp, chụp / chọn ảnh để nộp
import { useRef, useState } from 'react';
import { Icon } from '../../../core/Icon.jsx';
import AiBox from './AiBox.jsx';

export default function ItemCard({ idx, item, canEdit, canReview, verdict, setVerdict, onUpload, aiEnabled }) {
  const fileRef = useRef();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const p = item.photo;

  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true);
    setErr('');
    try {
      await onUpload(item.id, f);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const mv = verdict ?? p?.manager_verdict;
  return (
    <div className="card item">
      <div className="item-head">
        <span className="num">{idx}</span>
        <b className="grow">{item.title}</b>
        {mv === 'dat' && <span className="badge green">Đạt</span>}
        {mv === 'khong_dat' && <span className="badge red">Không đạt</span>}
      </div>
      {item.criteria && <div className="muted small criteria">Tiêu chí: {item.criteria}</div>}
      <div className="pair">
        <figure>
          <figcaption>Ảnh mẫu</figcaption>
          {item.sample_url ? (
            <a href={item.sample_url} target="_blank" rel="noreferrer">
              <img src={item.sample_url} alt="Ảnh mẫu" />
            </a>
          ) : (
            <div className="ph">Quản lý chưa đăng ảnh mẫu</div>
          )}
        </figure>
        <figure>
          <figcaption>Ảnh nộp</figcaption>
          {p?.url ? (
            <a href={p.url} target="_blank" rel="noreferrer">
              <img src={p.url} alt="Ảnh nộp" />
            </a>
          ) : p?.deleted ? (
            <div className="ph">Ảnh đã tự xóa sau 3 ngày</div>
          ) : (
            <div className="ph">{canEdit ? 'Chưa có ảnh' : 'Không có ảnh'}</div>
          )}
        </figure>
      </div>
      <AiBox photo={p} aiEnabled={aiEnabled} />
      {err && <div className="error">{err}</div>}
      {canEdit && (
        <>
          {/* Không ép mở camera: nhân viên chọn ảnh đã chụp bằng app Timemark */}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
          <button className="btn primary block" disabled={busy} onClick={() => fileRef.current.click()}>
            {busy ? 'Đang tải ảnh…' : p ? <><Icon name="arrow-repeat" /> Đổi ảnh</> : <><Icon name="camera" /> Chọn ảnh</>}
          </button>
        </>
      )}
      {canReview && p && (
        <div className="seg">
          <button className={'btn small' + (mv === 'dat' ? ' primary' : '')} onClick={() => setVerdict(p.id, 'dat')}>
            Đạt
          </button>
          <button className={'btn small' + (mv === 'khong_dat' ? ' danger' : '')} onClick={() => setVerdict(p.id, 'khong_dat')}>
            Không đạt
          </button>
        </div>
      )}
    </div>
  );
}
