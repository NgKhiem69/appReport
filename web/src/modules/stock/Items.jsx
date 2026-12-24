// Danh sách nguyên liệu. Bấm 1 dòng để xem chi tiết và nhập, hủy, sửa
import { useState } from 'react';
import { api, dateVN, todayVN } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import Sheet from '../../core/Sheet.jsx';
import InfoRows from '../../core/InfoRows.jsx';
import { Field, useSave } from '../../core/Form.jsx';
import { useOpenFirst, vnd, num, Empty, FormSheet, QtyInput, DayField } from '../../core/book.jsx';
import ItemForm from './ItemForm.jsx';
import PurchaseSheet from './PurchaseSheet.jsx';
import CountSheet from './CountSheet.jsx';
import { t } from '../../core/lang/index.js';

const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

export default function Items({ branchId, stock, reload }) {
  const list = stock.ingredients;
  const [search, setSearch] = useState('');
  const first = useOpenFirst();
  const [sheet, setSheet] = useState(first && { name: list.length ? first : 'add' }); // { name: 'view' | 'add' | 'edit' | 'buy' | 'waste' | 'count', id }
  const item = list.find((i) => i.id === sheet?.id);
  const found = list.filter((i) => plain(i.name).includes(plain(search.trim())));
  const value = list.reduce((s, i) => s + Math.max(0, i.qty) * i.avg_cost, 0);
  const props = {
    branchId, item,
    onClose: () => setSheet(null),
    onDone: () => {
      setSheet(null);
      reload();
    },
  };

  return (
    <>
      <div className="book-top">
        {list.length > 0 && (
          <>
            <button className="btn primary" onClick={() => setSheet({ name: 'buy' })}><Icon name="truck" /> {t('Nhập hàng')}</button>
            <button className="btn" onClick={() => setSheet({ name: 'count' })}><Icon name="clipboard-check" /> {t('Kiểm kê')}</button>
          </>
        )}
        <button className={'btn' + (list.length ? '' : ' primary')} onClick={() => setSheet({ name: 'add' })}><Icon name="plus-lg" /> {t('Thêm nguyên liệu')}</button>
        {list.length > 6 && <input type="search" placeholder={t('Tìm nguyên liệu')} aria-label={t('Tìm nguyên liệu')} value={search} onChange={(e) => setSearch(e.target.value)} />}
      </div>

      {!list.length ? (
        <Empty icon="box-seam">{t('Thêm từng nguyên liệu quán đang dùng, kèm số lượng còn lại. Sau đó sang trang Món và giá vốn để ghi công thức.')}</Empty>
      ) : (
        <>
          <p className="page-hint muted">{t`${list.length} nguyên liệu, giá trị tồn ${vnd(value)}`}</p>
          <div className="card rows">
            {found.map((i) => (
              <button key={i.id} onClick={() => setSheet({ name: 'view', id: i.id })}>
                <span className="grow">
                  <b>{i.name}</b>
                  {i.qty < 0 ? <span className="badge red">{t('Âm, cần kiểm kê')}</span> : i.low && i.min_qty > 0 && <span className="badge red">{t('Sắp hết')}</span>}
                  {i.expiry && i.expiry <= todayVN() && i.qty > 0 && <span className="badge orange">{t('Hết hạn')}</span>}
                  <small>{t`Tối thiểu ${num(i.min_qty)} ${i.unit}`}</small>
                </span>
                <span className="amount">{num(i.qty)} {i.unit}</span>
                <Icon name="chevron-right" />
              </button>
            ))}
            {!found.length && <p className="muted">{t('Không tìm thấy nguyên liệu nào.')}</p>}
          </div>
        </>
      )}

      {sheet?.name === 'view' && <ItemView {...props} go={(name) => setSheet({ name, id: item.id })} />}
      {(sheet?.name === 'add' || sheet?.name === 'edit') && <ItemForm {...props} />}
      {sheet?.name === 'buy' && <PurchaseSheet {...props} stock={stock} />}
      {sheet?.name === 'waste' && <WasteSheet {...props} />}
      {sheet?.name === 'count' && <CountSheet {...props} list={list} />}
    </>
  );
}

function ItemView({ item: i, branchId, onClose, onDone, go }) {
  const { busy, err, run } = useSave();
  const remove = async () => {
    if (!confirm(t`Xóa ${i.name} khỏi danh sách? Số liệu cũ vẫn được giữ.`)) return;
    if (await run(() => api(`/stock/ingredients/${i.id}?branch_id=${branchId}`, { method: 'DELETE' }))) onDone();
  };
  return (
    <Sheet title={i.name} onClose={onClose}>
      <p className="big-num"><span className="muted">{t('Còn lại')}</span><b>{num(i.qty)} {i.unit}</b></p>
      <InfoRows
        rows={[
          ['tag', t('Giá vốn bình quân'), `${num(i.avg_cost)}đ / ${i.unit}`],
          ['cash', t('Giá trị tồn'), vnd(Math.max(0, i.qty) * i.avg_cost)],
          ['bell', t('Báo khi còn'), `${num(i.min_qty)} ${i.unit}`],
          ['box', t('Quy đổi'), i.buy_unit !== i.unit && `1 ${i.buy_unit} = ${num(i.per_buy)} ${i.unit}`],
          ['calendar3', t('Hạn dùng'), dateVN(i.expiry)],
          ['shop', t('Nhà cung cấp'), i.supplier],
        ]}
      />
      {err && <div className="error">{err}</div>}
      <div className="sheet-actions">
        <button className="btn primary" onClick={() => go('buy')}><Icon name="truck" /> {t('Nhập hàng')}</button>
        <button className="btn" onClick={() => go('waste')}><Icon name="trash3" /> {t('Hủy hàng')}</button>
        <button className="btn" onClick={() => go('edit')}><Icon name="pencil" /> {t('Sửa')}</button>
        <button className="btn danger" disabled={busy} onClick={remove}>{t('Xóa')}</button>
      </div>
    </Sheet>
  );
}

function WasteSheet({ item: i, branchId, onClose, onDone }) {
  const [v, setV] = useState({ qty: '', note: '', date: todayVN() });
  return (
    <FormSheet title={t`Hủy ${i.name}`} dirty={!!v.qty} onClose={onClose} onDone={onDone} saveLabel={t('Trừ khỏi kho')} onSave={() => api('/stock/waste', { method: 'POST', body: { ...v, ingredient_id: i.id, branch_id: branchId } })}>
      <Field label={t`Số lượng (${i.unit})`} hint={t`Trong kho còn ${num(i.qty)} ${i.unit}`}><QtyInput value={v.qty} required onChange={(qty) => setV({ ...v, qty })} /></Field>
      <Field label={t('Lý do')}><input value={v.note} maxLength={200} placeholder={t('vd hết hạn, đổ, pha hỏng')} onChange={(e) => setV({ ...v, note: e.target.value })} /></Field>
      <DayField value={v.date} onChange={(date) => setV({ ...v, date })} />
    </FormSheet>
  );
}
