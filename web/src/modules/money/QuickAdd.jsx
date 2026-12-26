// Nút dấu cộng ở góc dưới bên phải: bấm vào chọn loại giao dịch rồi ghi ngay, không cần rời trang đang xem
import { useState } from 'react';
import { useAuth, isAdmin } from '../../core/App.jsx';
import { useBranch } from '../../core/branch.js';
import BranchPicker from '../../core/BranchPicker.jsx';
import { bookChanged, useLoad, Loading } from '../../core/book.jsx';
import { Icon } from '../../core/Icon.jsx';
import Sheet from '../../core/Sheet.jsx';
import { t } from '../../core/lang/index.js';
import PurchaseSheet from '../stock/PurchaseSheet.jsx';
import ItemForm from '../stock/ItemForm.jsx';
import SaleSheet from './SaleSheet.jsx';
import EntrySheet from './EntrySheet.jsx';
import { TransferSheet } from './Funds.jsx';

const BUY = ['buy', 'box-seam', t('Nhập nguyên liệu'), t('Tăng tồn kho, tính lại giá vốn')];
const KINDS = [
  ['sale', 'bag-check', t('Đơn bán hàng'), t('Tự tính doanh thu, giá vốn và trừ kho')],
  ['expense', 'arrow-up-right', t('Chi phí vận hành'), t('Điện nước, thuê nhà, quảng cáo')],
  ['income', 'arrow-down-left', t('Thu nhập khác'), t('Hoàn tiền nhà cung cấp, bán phế liệu')],
  BUY,
  ['transfer', 'arrow-left-right', t('Chuyển quỹ, đối soát tiền về'), t('Không tính vào doanh thu hay chi phí')],
];

export default function QuickAdd() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="fab" onClick={() => setOpen(true)} aria-label={t('Thêm nhanh giao dịch')} title={t('Thêm nhanh giao dịch')}><Icon name="plus-lg" /></button>
      {open && <AddSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function AddSheet({ onClose }) {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const branch = useBranch();
  // Đang xem mọi chi nhánh thì phải chọn 1 chi nhánh trước, để không ghi nhầm chỗ
  const branchId = branch.id || (branch.branches.length === 1 ? branch.branches[0].id : '');
  const [kind, setKind] = useState('');
  const done = () => {
    onClose();
    bookChanged(); // trang đang mở tự tải lại số mới
  };
  if (kind) return <KindSheet kind={kind} branchId={branchId} onClose={onClose} onDone={done} />;
  return (
    <Sheet title={t('Thêm nhanh giao dịch')} onClose={onClose}>
      <div className="add-branch"><BranchPicker branch={branch} /></div>
      {branch.branches.length > 1 && !branchId && <div className="notice">{t('Chọn chi nhánh trước khi ghi.')}</div>}
      <div className="add-kinds">
        {(admin ? KINDS : [BUY]).map(([k, icon, label, note]) => (
          <button key={k} type="button" className={'add-kind ' + k} disabled={!branchId} onClick={() => setKind(k)}>
            <Icon name={icon} />
            <span><b>{label}</b><small>{note}</small></span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/** Mở đúng bảng ghi của loại đã chọn. Đây là các bảng dùng chung với trang Thu chi, Quỹ và Kho */
function KindSheet({ kind, ...props }) {
  const buy = kind === 'buy';
  const { data, err } = useLoad((buy ? '/stock' : '/money/funds') + '?branch_id=' + props.branchId);
  if (!data) return <Sheet title={t('Thêm nhanh giao dịch')} onClose={props.onClose}><Loading err={err} /></Sheet>;
  if (buy) return data.ingredients.length ? <PurchaseSheet {...props} stock={data} /> : <ItemForm {...props} />;
  if (kind === 'transfer') return <TransferSheet {...props} funds={data.funds} />;
  const funds = data.funds.map(({ id, kind: k }) => ({ id, kind: k }));
  return kind === 'sale' ? <SaleSheet {...props} funds={funds} /> : <EntrySheet {...props} funds={funds} kind={kind} />;
}
