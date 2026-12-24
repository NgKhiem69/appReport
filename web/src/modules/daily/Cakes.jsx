// Sổ bánh của nhân viên: ca sáng ghi lấy ra, ca tối xem lại và lấy thêm, cuối ca tối ghi còn lại rồi chốt sổ
import { useState } from 'react';
import { hhmm } from '../../core/api.js';
import { useAuth } from '../../core/App.jsx';
import { Icon } from '../../core/Icon.jsx';
import { toMin } from '../../core/shifts.js';
import { useLoad, Loading, Empty } from '../../core/book.jsx';
import { ItemPhoto, SaveBar, Stepper, useCounts, whoWhen } from './parts.jsx';
import { t } from '../../core/lang/index.js';

const STEPS = [['am', t('Ca sáng')], ['pm', t('Ca tối')], ['left', t('Cuối ca tối')]];
const HINT = {
  am: t('Lấy bánh nào ra quầy thì ghi số cái. Bánh tồn hôm qua bày lại thì cộng vào luôn.'),
  pm: t('Xem ca sáng đã lấy ra gì. Lấy thêm thì ghi số lấy thêm, không lấy thì để trống.'),
  left: t('Đếm bánh còn trên quầy, hết sạch thì ghi 0. Ghi đủ rồi bấm Chốt sổ.'),
};
/** Bước hợp với giờ này. Hai ca chồng giờ 15h–17h nên nhân viên vẫn tự chọn lại được */
const stepNow = () => {
  const min = toMin(hhmm(new Date().toISOString()));
  return min < toMin('15:00') ? 'am' : min < toMin('21:00') ? 'pm' : 'left';
};

export default function Cakes() {
  const { user } = useAuth();
  const [step, setStep] = useState(stepNow);
  const { data, err, reload } = useLoad('/daily/cakes');
  const counts = useCounts({ path: '/daily/cakes', branchId: user.branch_id, data, reload });
  if (!data) return <Loading err={err} />;
  if (!data.items.length) return <Empty icon="basket">{t('Chưa có loại bánh nào. Quản lý thêm ở trang Bánh và tủ lạnh.')}</Empty>;

  const taken = (i) => Number(counts.value(i, 'am') || 0) + Number(counts.value(i, 'pm') || 0);
  const list = step === 'left' ? data.items.filter((i) => taken(i) > 0) : data.items;
  const missing = list.filter((i) => counts.value(i, 'left') === '').length;
  const closeBook = async () => {
    if (confirm(t('Chốt sổ bánh hôm nay? Chốt rồi chỉ quản lý sửa được.'))) await counts.close();
  };

  return (
    <>
      {data.closed && <div className="notice good"><Icon name="lock" /> {t`Sổ hôm nay đã chốt lúc ${hhmm(data.closed.at)}, ${data.closed.name}. Cần sửa thì báo quản lý.`}</div>}
      <div className="switch book-tabs">
        {STEPS.map(([k, label]) => <button key={k} type="button" aria-pressed={step === k} onClick={() => setStep(k)}>{label}</button>)}
      </div>
      {!data.closed && <p className="page-hint muted">{HINT[step]}</p>}
      {!list.length && <Empty icon="basket">{t('Hôm nay chưa ghi bánh nào lấy ra.')}</Empty>}
      <div className="cake-grid">
        {list.map((i) => (
          <div key={i.id} className={'card cake' + (counts.isNew(i, step) ? ' edited' : '')}>
            <ItemPhoto item={i} icon="basket" />
            <b>{i.name}</b>
            <small>{cakeNote(i, step, taken(i), counts.value(i, 'left'))}</small>
            <Stepper label={i.name} value={counts.value(i, step)} disabled={!!data.closed} onChange={(v) => counts.set(i, step, v)} />
            <small className="who">{whoWhen(i[step])}</small>
          </div>
        ))}
      </div>
      {!data.closed && (step === 'left' ? list.length > 0 && (
        <SaveBar counts={counts} label={t('Chốt sổ')} disabled={missing > 0} onSave={closeBook}>{missing ? t`Còn ${missing} loại chưa đếm` : t('Đã đếm đủ')}</SaveBar>
      ) : (
        <SaveBar counts={counts}>{t`Đã lấy ra ${data.items.reduce((s, i) => s + taken(i), 0)} cái`}</SaveBar>
      ))}
    </>
  );
}

function cakeNote(i, step, taken, left) {
  if (step === 'am') return i.before === null ? '' : t`Tồn hôm qua ${i.before}`;
  if (step === 'pm') return t`Sáng lấy ra ${i.am?.qty ?? 0}`;
  return left === '' ? t`Lấy ra ${taken}` : t`Lấy ra ${taken}, đã hết ${Math.max(0, taken - left)}`;
}
