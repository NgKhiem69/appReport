// Danh sách loại bánh và món trong tủ lạnh: thêm, sửa tên / giá / ảnh, ẩn món không dùng nữa
import { useEffect, useState } from 'react';
import { api } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { Field, useSave } from '../../core/Form.jsx';
import { useLoad, vnd, Loading, FormSheet, MoneyInput } from '../../core/book.jsx';
import { ItemPhoto } from './parts.jsx';
import { t } from '../../core/lang/index.js';

const BOOKS = [
  { key: 'cake', title: t('Loại bánh'), add: t('Thêm bánh'), icon: 'basket', empty: t('Chưa có loại bánh nào.'), unit: 'cái', sample: t('vd Bánh croissant') },
  { key: 'fridge', title: t('Món trong tủ lạnh'), add: t('Thêm món'), icon: 'snow', empty: t('Chưa có món nào trong tủ lạnh.'), unit: 'hộp', sample: t('vd Sữa tươi') },
];

export default function ItemList({ branchId }) {
  const { data, err, reload } = useLoad('/daily/items?branch_id=' + branchId);
  const [sheet, setSheet] = useState(null); // { book, item? }
  if (!data) return <Loading err={err} />;
  return (
    <div className="money-cols">
      {BOOKS.map((book) => (
        <section key={book.key}>
          <h2 className="section list-title">{book.title} <button className="btn small on-page" onClick={() => setSheet({ book })}><Icon name="plus-lg" /> {book.add}</button></h2>
          <div className="card rows">
            {data[book.key].map((i) => (
              <button key={i.id} className={i.active ? '' : 'off'} onClick={() => setSheet({ book, item: i })}>
                <ItemPhoto item={i} icon={book.icon} />
                <span className="grow"><b>{i.name}</b>{!i.active && <span className="badge gray">{t('Đang ẩn')}</span>}<small>{book.key === 'cake' ? `${vnd(i.price)} / ${i.unit}` : t`Đếm theo ${i.unit}`}</small></span>
                <Icon name="chevron-right" />
              </button>
            ))}
            {!data[book.key].length && <p className="muted">{book.empty}</p>}
          </div>
        </section>
      ))}
      {sheet && <ItemSheet {...sheet} branchId={branchId} onClose={() => setSheet(null)} onDone={() => { setSheet(null); reload(); }} />}
    </div>
  );
}

function ItemSheet({ book, item, branchId, onClose, onDone }) {
  const first = { name: item?.name || '', unit: item?.unit || book.unit, price: item?.price || '' };
  const [v, setV] = useState(first);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(item?.photo || '');
  const hide = useSave();
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const save = () => {
    const form = new FormData();
    for (const [k, x] of Object.entries({ ...v, book: book.key, branch_id: branchId })) form.append(k, x);
    if (file) form.append('photo', file);
    return api(`/daily/items${item ? '/' + item.id : ''}?branch_id=${branchId}`, { method: item ? 'PUT' : 'POST', form });
  };
  const toggle = async () => {
    if (await hide.run(() => api(`/daily/items/${item.id}/active?branch_id=${branchId}`, { method: 'PUT', body: { active: !item.active } }))) onDone();
  };
  return (
    <FormSheet
      title={item ? item.name : book.add} dirty={!!file || JSON.stringify(v) !== JSON.stringify(first)} disabled={!v.name.trim()} onClose={onClose} onDone={onDone} onSave={save}
      foot={item && (
        <div className="sheet-danger">
          {hide.err && <div className="error">{hide.err}</div>}
          <button className="btn block" disabled={hide.busy} onClick={toggle}><Icon name={item.active ? 'eye-slash' : 'eye'} /> {item.active ? t('Ẩn khỏi sổ') : t('Hiện lại')}</button>
          {item.active && <p className="muted small">{t('Nhân viên không thấy món này nữa. Số đã ghi các ngày trước vẫn còn.')}</p>}
        </div>
      )}
    >
      <label className="item-pick">
        <ItemPhoto item={{ photo: preview }} icon={book.icon} />
        <span><Icon name="image" /> {preview ? t('Đổi ảnh') : t('Chọn ảnh')}</span>
        <input type="file" accept="image/*" aria-label={t('Chọn ảnh')} onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0])} />
      </label>
      <Field label={t('Tên')}><input value={v.name} maxLength={60} required placeholder={book.sample} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
      <div className={book.key === 'cake' ? 'two' : ''}>
        {book.key === 'cake' && <Field label={t('Giá bán (đ)')}><MoneyInput value={v.price} onChange={(price) => setV({ ...v, price })} /></Field>}
        <Field label={t('Đơn vị')}><input value={v.unit} maxLength={20} onChange={(e) => setV({ ...v, unit: e.target.value })} /></Field>
      </div>
    </FormSheet>
  );
}
