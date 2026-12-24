// Sổ tủ lạnh của nhân viên: trong tủ có gì, còn bao nhiêu. Ghi lại trong ngày thì số mới thay số cũ
import { useAuth } from '../../core/App.jsx';
import { useLoad, Loading, Empty } from '../../core/book.jsx';
import { ItemPhoto, SaveBar, Stepper, lastCount, useCounts, whoWhen } from './parts.jsx';
import { t } from '../../core/lang/index.js';

export default function Fridge() {
  const { user } = useAuth();
  const { data, err, reload } = useLoad('/daily/fridge');
  const counts = useCounts({ path: '/daily/fridge', branchId: user.branch_id, data, reload });
  if (!data) return <Loading err={err} />;
  if (!data.items.length) return <Empty icon="snow">{t('Chưa có món nào trong sổ. Quản lý thêm ở trang Bánh và tủ lạnh.')}</Empty>;
  return (
    <>
      <p className="page-hint muted">{t('Mở tủ, đếm từng món rồi ghi số còn lại. Hết thì ghi 0.')}</p>
      <FridgeRows items={data.items} counts={counts} />
      <SaveBar counts={counts}>{t`Đã đếm ${data.items.filter((i) => i.count).length} / ${data.items.length} món`}</SaveBar>
    </>
  );
}

export const FridgeRows = ({ items, counts }) => (
  <div className="card fridge-rows">
    {items.map((i) => (
      <div key={i.id} className={counts.isNew(i, 'count') ? 'edited' : ''}>
        <ItemPhoto item={i} icon="snow" />
        <span className="grow"><b>{i.name}</b> <span className="muted">({i.unit})</span><small>{whoWhen(i.count) || lastCount(i)}</small></span>
        <Stepper decimal label={i.name} value={counts.value(i, 'count')} onChange={(v) => counts.set(i, 'count', v)} />
      </div>
    ))}
  </div>
);
