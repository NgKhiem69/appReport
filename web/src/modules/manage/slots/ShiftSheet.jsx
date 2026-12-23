// Bảng chỉnh ca của chi nhánh: có mấy ca, giờ vào ca / tan ca, và giờ chụp ảnh đầu ca, giữa ca, cuối ca của từng ca
import { useState } from 'react';
import { Icon } from '../../../core/Icon.jsx';
import TimeInput from '../../../core/TimeInput.jsx';
import Sheet from '../../../core/Sheet.jsx';
import { useSave } from '../../../core/Form.jsx';
import { fromMin, toMin } from '../../../core/shifts.js';
import { t } from '../../../core/lang/index.js';

const MOMENTS = [['dau', t('Đầu ca')], ['giua', t('Giữa ca')], ['cuoi', t('Cuối ca')]];
const length = ([from, to]) => (toMin(to) - toMin(from) + 1440) % 1440 || 15;

/** Đổi giờ ca thì giờ chụp chạy theo, giữ nguyên độ dài mỗi lần chụp */
function retime(s, start, end) {
  const mid = toMin(start) + Math.round(((toMin(end) - toMin(start) + 1440) % 1440 || 1440) / 2);
  const from = (m, k) => [fromMin(m), fromMin(m + length(s[k]))];
  return { ...s, start, end, dau: from(toMin(start), 'dau'), giua: from(mid, 'giua'), cuoi: [fromMin(toMin(end) - length(s.cuoi)), end] };
}

let nextKey = 0;
const EMPTY = { dau: ['00:00', '00:15'], giua: ['00:00', '00:15'], cuoi: ['00:00', '00:15'] };

export default function ShiftSheet({ shifts, onSave, onClose }) {
  const [initial] = useState(() => shifts.map((s) => ({ ...s, key: ++nextKey })));
  const [list, setList] = useState(initial);
  const { busy, err, run } = useSave();
  const change = (key, fn) => setList((old) => old.map((s) => (s.key === key ? fn(s) : s)));
  const setWindow = (key, m, i, v) => change(key, (s) => ({ ...s, [m]: s[m].map((x, j) => (j === i ? v : x)) }));
  // Ca mới nối tiếp ca cuối, dài bằng ca cuối
  const add = () => {
    const last = list.at(-1);
    const long = (toMin(last.end) - toMin(last.start) + 1440) % 1440 || 1440;
    setList([...list, { ...retime(EMPTY, last.end, fromMin(toMin(last.end) + long)), key: ++nextKey }]);
  };
  const time = (label, value, onChange) => <TimeInput aria-label={label} value={value} onChange={onChange} />;

  return (
    <Sheet title={t('Ca làm của chi nhánh')} onClose={onClose} dirty={JSON.stringify(list) !== JSON.stringify(initial)}>
      <form className="sheet-form" onSubmit={(e) => { e.preventDefault(); run(() => onSave(list.map(({ key, ...s }) => s))); }}>
        <p className="muted sheet-lead">{t`Đang có ${list.length} ca mỗi ngày. Đổi giờ ca thì giờ chụp tự chạy theo, sau đó chỉnh riêng từng giờ nếu cần.`}</p>
        {list.map((s, i) => {
          const n = t`Ca ${i + 1}`;
          return (
            <section key={s.key} className="shift-edit" aria-label={n}>
              <header>
                <h3>{n}</h3>
                {list.length > 1 && <button type="button" className="icon-btn danger" aria-label={t`Xóa ca ${i + 1}`} onClick={() => setList(list.filter((x) => x.key !== s.key))}><Icon name="trash" /></button>}
              </header>
              <div className="shift-row main">
                <span>{t('Giờ làm')}</span>
                {time(`${n}: ${t('vào ca')}`, s.start, (v) => change(s.key, (x) => retime(x, v, x.end)))}
                <i>–</i>
                {time(`${n}: ${t('tan ca')}`, s.end, (v) => change(s.key, (x) => retime(x, x.start, v)))}
              </div>
              {MOMENTS.map(([m, label]) => (
                <div key={m} className="shift-row">
                  <span>{t('Chụp')} {label.toLowerCase()}</span>
                  {time(`${n}, ${label}: ${t('từ')}`, s[m][0], (v) => setWindow(s.key, m, 0, v))}
                  <i>–</i>
                  {time(`${n}, ${label}: ${t('đến')}`, s[m][1], (v) => setWindow(s.key, m, 1, v))}
                </div>
              ))}
            </section>
          );
        })}
        {list.length < 8 && <button type="button" className="btn" onClick={add}><Icon name="plus-lg" /> {t('Thêm ca')}</button>}
        <div className="notice">{t('Áp dụng ngay hôm nay cho mọi khung ảnh và ca chốt thu ngân của chi nhánh. Báo cáo đã gửi giữ nguyên.')}</div>
        {err && <div className="error">{err}</div>}
        <button className="btn primary" disabled={busy}>{busy ? t('Đang lưu…') : t('Lưu')}</button>
      </form>
    </Sheet>
  );
}
