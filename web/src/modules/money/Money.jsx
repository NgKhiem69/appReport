// Trang Tài chính (quản trị): lãi lỗ, thu chi, 4 quỹ, công nợ của từng chi nhánh
import { useBranch } from '../../core/branch.js';
import BranchPicker from '../../core/BranchPicker.jsx';
import { useTab, Loading } from '../../core/book.jsx';
import Report from './Report.jsx';
import Entries from './Entries.jsx';
import Funds from './Funds.jsx';
import Debts from './Debts.jsx';
import { t } from '../../core/lang/index.js';

const PAGES = { 'lai-lo': Report, 'thu-chi': Entries, quy: Funds, 'cong-no': Debts };

export default function Money() {
  const branch = useBranch({ one: true });
  const [tab, bar] = useTab([['lai-lo', t('Lãi lỗ')], ['thu-chi', t('Thu chi')], ['quy', t('Quỹ')], ['cong-no', t('Công nợ')]]);
  const Page = PAGES[tab];
  if (!branch.id) return <Loading />;
  return (
    <>
      <div className="branch-row"><BranchPicker branch={branch} /></div>
      {bar}
      <Page key={branch.id} branchId={branch.id} />
    </>
  );
}
