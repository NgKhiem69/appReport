// Trang Bánh và tủ lạnh của quản lý: xem sổ từng ngày, sửa số, thêm loại bánh và món trong tủ
import { useState } from 'react';
import { todayVN } from '../../core/api.js';
import { useBranch } from '../../core/branch.js';
import BranchPicker from '../../core/BranchPicker.jsx';
import { useLoad, useTab, Loading, Empty } from '../../core/book.jsx';
import CakeDay from './CakeDay.jsx';
import ItemList from './ItemList.jsx';
import { FridgeRows } from './Fridge.jsx';
import { DayNav, SaveBar, useCounts } from './parts.jsx';
import { t } from '../../core/lang/index.js';

const TABS = [['banh', t('Sổ bánh')], ['tu-lanh', t('Sổ tủ lạnh')], ['danh-sach', t('Danh sách')]];

export default function Daily() {
  const branch = useBranch({ one: true });
  const [tab, bar] = useTab(TABS);
  if (!branch.id) return <Loading />;
  const Page = { banh: CakeDay, 'tu-lanh': FridgeDay, 'danh-sach': ItemList }[tab];
  return (
    <>
      <div className="branch-row"><BranchPicker branch={branch} /></div>
      {bar}
      <Page key={branch.id} branchId={branch.id} />
    </>
  );
}

function FridgeDay({ branchId }) {
  const [date, setDate] = useState(todayVN());
  const { data, err, reload } = useLoad(`/daily/fridge?branch_id=${branchId}&date=${date}`);
  const counts = useCounts({ path: '/daily/fridge', branchId, data, reload });
  const go = (d) => {
    if (counts.rows.length && !confirm(t('Bỏ các thay đổi chưa lưu?'))) return;
    counts.reset();
    setDate(d);
  };
  return (
    <>
      <DayNav date={date} onChange={go} />
      {!data ? <Loading err={err} /> : !data.items.length ? (
        <Empty icon="snow">{t('Chưa có món nào. Sang mục Danh sách để thêm món trong tủ lạnh, nhân viên sẽ ghi số lượng mỗi ngày.')}</Empty>
      ) : (
        <>
          <FridgeRows items={data.items} counts={counts} />
          <SaveBar counts={counts}>{t`Đã đếm ${data.items.filter((i) => i.count).length} / ${data.items.length} món`}</SaveBar>
        </>
      )}
    </>
  );
}
