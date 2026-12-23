// Lịch sử kho: nhập, hủy, kiểm kê theo ngày. Ghi nhầm thì xóa, tồn và quỹ tự tính lại
import { useState } from 'react';
import { api } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { useSave } from '../../core/Form.jsx';
import { useLoad, vnd, num, Loading, Empty, RangePicker, rangeOf, byDay, DayHead } from '../../core/book.jsx';
import { t } from '../../core/lang/index.js';

const KIND = { open: [t('Tồn ban đầu'), 'flag'], in: [t('Nhập hàng'), 'truck'], waste: [t('Hủy hàng'), 'trash3'], count: [t('Kiểm kê'), 'clipboard-check'] };

export default function Moves({ branchId, reload: reloadStock }) {
  const [range, setRange] = useState(() => rangeOf('month'));
  const { data, err, reload } = useLoad(`/stock/moves?branch_id=${branchId}&from=${range.from}&to=${range.to}`);
  const del = useSave();
  const remove = async (m) => {
    const ask = m.kind === 'in' ? (m.on_debt ? t`Xóa lần nhập ${m.name}? Khoản nợ đi kèm cũng bị xóa.` : t`Xóa lần nhập ${m.name}? Tiền trả lại quỹ.`) : t`Xóa dòng ${KIND[m.kind][0]} ${m.name}?`;
    if (!confirm(ask)) return;
    if (await del.run(() => api(`/stock/moves/${m.id}?branch_id=${branchId}`, { method: 'DELETE' }))) {
      reload();
      reloadStock();
    }
  };
  return (
    <>
      <RangePicker range={range} onChange={setRange} />
      {del.err && <div className="error">{del.err}</div>}
      {!data ? <Loading err={err} /> : !data.moves.length ? (
        <Empty icon="clock-history">{t('Chưa có lần nhập, hủy hay kiểm kê nào trong khoảng này.')}</Empty>
      ) : (
        byDay(data.moves).map(([date, list]) => (
          <section key={date}>
            <DayHead date={date} />
            <div className="card rows">
              {list.map((m) => (
                <div key={m.id}>
                  <Icon name={KIND[m.kind][1]} />
                  <span className="grow">
                    <b>{m.name}</b>
                    <small>{[KIND[m.kind][0], m.on_debt ? t('ghi nợ') : '', m.kind === 'count' ? t`đếm được ${num(m.counted)} ${m.unit}` : '', m.note, m.by_name].filter(Boolean).join(', ')}</small>
                  </span>
                  <span className="amount">{m.qty > 0 && '+'}{num(m.qty)} {m.unit}{Math.round(m.value) !== 0 && <small>{vnd(Math.abs(m.value))}</small>}</span>
                  {m.kind !== 'open' && <button className="icon-btn" disabled={del.busy} aria-label={t`Xóa dòng ${KIND[m.kind][0]} ${m.name}`} onClick={() => remove(m)}><Icon name="trash" /></button>}
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </>
  );
}
