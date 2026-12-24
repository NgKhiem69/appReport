// 3 trang tài chính của quản trị: Thu chi và bán hàng, Quỹ và công nợ, Lãi lỗ. Mỗi trang xem 1 chi nhánh
import { useBranch } from '../../core/branch.js';
import BranchPicker from '../../core/BranchPicker.jsx';
import { useTab, Loading } from '../../core/book.jsx';
import Report from './Report.jsx';
import Entries from './Entries.jsx';
import Funds from './Funds.jsx';
import Debts from './Debts.jsx';
import { t } from '../../core/lang/index.js';

function BranchPage({ page: Page, bar }) {
  const branch = useBranch({ one: true });
  if (!branch.id) return <Loading />;
  return (
    <>
      <div className="branch-row"><BranchPicker branch={branch} /></div>
      {bar}
      <Page key={branch.id} branchId={branch.id} />
    </>
  );
}

export const ProfitPage = () => <BranchPage page={Report} />;
export const EntriesPage = () => <BranchPage page={Entries} />;
export function FundsPage() {
  const [tab, bar] = useTab([['quy', t('Quỹ')], ['cong-no', t('Công nợ')]]);
  return <BranchPage page={tab === 'quy' ? Funds : Debts} bar={bar} />;
}
