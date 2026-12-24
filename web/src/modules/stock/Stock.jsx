// Trang Kho nguyên liệu và trang Món và giá vốn. Chỉ quản trị và quản lý vào được
import { useBranch } from '../../core/branch.js';
import BranchPicker from '../../core/BranchPicker.jsx';
import { useLoad, useTab, Loading } from '../../core/book.jsx';
import Items from './Items.jsx';
import Dishes from './Dishes.jsx';
import Moves from './Moves.jsx';
import { t } from '../../core/lang/index.js';

/** Cả hai trang đều cần danh sách nguyên liệu của chi nhánh đang chọn */
function StockPage({ page: Page, bar }) {
  const branch = useBranch({ one: true });
  const stock = useLoad(branch.id ? '/stock?branch_id=' + branch.id : null);
  if (!branch.id) return <Loading />;
  return (
    <>
      <div className="branch-row"><BranchPicker branch={branch} /></div>
      {bar}
      {stock.data ? <Page key={branch.id} branchId={branch.id} stock={stock.data} reload={stock.reload} /> : <Loading err={stock.err} />}
    </>
  );
}

export default function Stock() {
  const [tab, bar] = useTab([['nguyen-lieu', t('Nguyên liệu')], ['lich-su', t('Lịch sử')]]);
  return <StockPage page={tab === 'lich-su' ? Moves : Items} bar={bar} />;
}
export const DishPage = () => <StockPage page={Dishes} />;
