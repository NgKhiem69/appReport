// Công nợ: quán đang nợ ai, ai đang nợ quán. Trả hoặc thu từng phần
import { useState } from 'react';
import { api, dateVN, todayVN } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { Field, Picks, Toggle, useSave } from '../../core/Form.jsx';
import { useLoad, vnd, Loading, Empty, FormSheet, MoneyInput, FundField, DayField } from '../../core/book.jsx';
import { t } from '../../core/lang/index.js';

const DIRECTIONS = [['payable', t('Quán đang nợ')], ['receivable', t('Người khác nợ quán')]];

export default function Debts({ branchId }) {
  const { data, err, reload } = useLoad('/money/debts?branch_id=' + branchId);
  const { data: money, reload: reloadFunds } = useLoad('/money/funds?branch_id=' + branchId);
  const [open, setOpen] = useState(null); // 'add' hoặc khoản nợ
  const [showPaid, setShowPaid] = useState(false);
  if (!data || !money) return <Loading err={err} />;
  const props = { branchId, funds: money.funds, onClose: () => setOpen(null), onDone: () => { setOpen(null); reload(); reloadFunds(); } };
  const paid = data.debts.filter((d) => d.left <= 0).length;
  return (
    <div className="narrow">
      <div className="book-top"><button className="btn primary" onClick={() => setOpen('add')}><Icon name="plus-lg" /> {t('Thêm công nợ')}</button></div>
      {!data.debts.length && <Empty icon="journal-check">{t('Chưa có khoản nợ nào. Nhập hàng chọn Ghi nợ thì khoản nợ tự hiện ở đây.')}</Empty>}
      {DIRECTIONS.map(([key, label]) => {
        const list = data.debts.filter((d) => d.direction === key && (showPaid || d.left > 0));
        if (!list.length) return null;
        return (
          <section key={key}>
            <h2 className="section">{label} <small>{vnd(list.reduce((s, d) => s + d.left, 0))}</small></h2>
            <div className="card rows">
              {list.map((d) => (
                <button key={d.id} onClick={() => setOpen(d)}>
                  <span className="grow">
                    <b>{d.partner}</b>{d.left > 0 && d.due && d.due <= todayVN() && <span className="badge red">{t('Đến hạn')}</span>}
                    <small>{[d.note, d.due && t`hạn ${dateVN(d.due)}`, d.paid > 0 && t`đã trả ${vnd(d.paid)}`].filter(Boolean).join(', ')}</small>
                  </span>
                  <span className="amount">{d.left > 0 ? vnd(d.left) : t('Đã xong')}</span>
                  <Icon name="chevron-right" />
                </button>
              ))}
            </div>
          </section>
        );
      })}
      {paid > 0 && <Toggle on={showPaid} onChange={setShowPaid}>{t`Hiện ${paid} khoản đã xong`}</Toggle>}
      {open === 'add' && <AddSheet {...props} />}
      {open?.id && <PaySheet {...props} debt={open} />}
    </div>
  );
}

function AddSheet({ branchId, onClose, onDone }) {
  const [v, setV] = useState({ direction: 'payable', partner: '', amount: '', note: '', due: '', date: todayVN() });
  const set = (k) => (x) => setV({ ...v, [k]: x?.target ? x.target.value : x });
  return (
    <FormSheet title={t('Thêm công nợ')} dirty={!!(v.partner || v.amount)} onClose={onClose} onDone={onDone} onSave={() => api('/money/debts', { method: 'POST', body: { ...v, branch_id: branchId } })}>
      <Picks label={t('Ai nợ ai')} options={DIRECTIONS} value={v.direction} onPick={set('direction')} />
      <Field label={v.direction === 'payable' ? t('Nợ ai') : t('Ai nợ')}><input value={v.partner} required maxLength={80} onChange={set('partner')} /></Field>
      <Field label={t('Số tiền (đ)')}><MoneyInput value={v.amount} required onChange={set('amount')} /></Field>
      <Field label={t('Ghi chú')}><input value={v.note} maxLength={200} onChange={set('note')} /></Field>
      <DayField label={t('Hạn trả (nếu có)')} value={v.due} onChange={set('due')} max={undefined} />
    </FormSheet>
  );
}

function PaySheet({ debt: d, funds, branchId, onClose, onDone }) {
  const [v, setV] = useState({ amount: Math.max(0, d.left), fund_id: funds[0].id, date: todayVN() });
  const set = (k) => (x) => setV({ ...v, [k]: x });
  const del = useSave();
  const remove = async () => {
    if (!confirm(t`Xóa khoản nợ ${d.partner}?`)) return;
    if (await del.run(() => api(`/money/debts/${d.id}?branch_id=${branchId}`, { method: 'DELETE' }))) onDone();
  };
  const mine = d.direction === 'payable';
  return (
    <FormSheet
      title={d.partner} dirty={false} disabled={d.left <= 0} onClose={onClose} onDone={onDone} saveLabel={mine ? t('Ghi đã trả') : t('Ghi đã thu')}
      onSave={() => api(`/money/debts/${d.id}/pay`, { method: 'POST', body: { ...v, branch_id: branchId } })}
      foot={!d.paid && !d.from_purchase && <div className="sheet-danger">{del.err && <div className="error">{del.err}</div>}<button className="btn danger" disabled={del.busy} onClick={remove}><Icon name="trash" /> {t('Xóa khoản nợ')}</button></div>}
    >
      <p className="big-num"><span className="muted">{t`Còn lại trên tổng ${vnd(d.amount)}`}</span><b>{vnd(d.left)}</b></p>
      {d.left > 0 && (
        <>
          <Field label={mine ? t('Trả lần này (đ)') : t('Thu lần này (đ)')}><MoneyInput value={v.amount} required onChange={set('amount')} /></Field>
          <FundField label={mine ? t('Trả bằng') : t('Tiền vào quỹ')} funds={funds} value={v.fund_id} onChange={set('fund_id')} />
          <DayField value={v.date} onChange={set('date')} />
        </>
      )}
    </FormSheet>
  );
}
