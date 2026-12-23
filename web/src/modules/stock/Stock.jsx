// Trang Sổ tồn kho. Nhân viên xem số còn lại; quản lý nhập hàng, hủy hàng, kiểm kê, đặt công thức món
import { useAuth, isManager } from '../../core/App.jsx';
import { useBranch } from '../../core/branch.js';
import BranchPicker from '../../core/BranchPicker.jsx';
import { dateVN } from '../../core/api.js';
import { useLoad, useTab, num, Loading, Empty } from '../../core/book.jsx';
import Items from './Items.jsx';
import Dishes from './Dishes.jsx';
import Moves from './Moves.jsx';
import { t } from '../../core/lang/index.js';

export default function Stock() {
  const { user } = useAuth();
  return isManager(user) ? <StockBook /> : <StockView />;
}

const TABS = [['nguyen-lieu', t('Nguyên liệu')], ['mon', t('Món')], ['lich-su', t('Lịch sử')]];

function StockBook() {
  const branch = useBranch({ one: true });
  const [tab, bar] = useTab(TABS);
  const stock = useLoad(branch.id ? '/stock?branch_id=' + branch.id : null);
  if (!branch.id) return <Loading />;
  const Page = { 'nguyen-lieu': Items, mon: Dishes, 'lich-su': Moves }[tab];
  return (
    <>
      <div className="branch-row"><BranchPicker branch={branch} /></div>
      {bar}
      {stock.data ? <Page key={branch.id} branchId={branch.id} stock={stock.data} reload={stock.reload} /> : <Loading err={stock.err} />}
    </>
  );
}

function StockView() {
  const { data, err } = useLoad('/stock');
  if (!data) return <Loading err={err} />;
  if (!data.ingredients.length) return <Empty icon="box-seam">{t('Quản lý chưa thêm nguyên liệu nào.')}</Empty>;
  return (
    <div className="card rows narrow">
      {data.ingredients.map((i) => (
        <div key={i.id}>
          <span className="grow"><b>{i.name}</b>{i.low && <span className="badge red">{t('Sắp hết')}</span>}{i.expiry && <small>{t('Hạn dùng')} {dateVN(i.expiry)}</small>}</span>
          <span className="amount">{num(i.qty)} {i.unit}</span>
        </div>
      ))}
    </div>
  );
}
