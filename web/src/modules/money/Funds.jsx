// 4 quỹ và số dư. Chuyển tiền giữa các quỹ, sửa số dư cho khớp tiền thật
import { useState } from 'react';
import { api, todayVN } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { Field, Picks } from '../../core/Form.jsx';
import { useLoad, vnd, FUND_LABEL, FUND_ICON, Loading, FormSheet, MoneyInput, FundField, DayField } from '../../core/book.jsx';
import { t } from '../../core/lang/index.js';

export default function Funds({ branchId }) {
  const { data, err, reload } = useLoad('/money/funds?branch_id=' + branchId);
  const [open, setOpen] = useState(null); // 'transfer' hoặc quỹ đang sửa
  if (!data) return <Loading err={err} />;
  const props = { branchId, onClose: () => setOpen(null), onDone: () => { setOpen(null); reload(); } };
  return (
    <div className="narrow">
      <div className="book-top"><button className="btn primary" onClick={() => setOpen('transfer')}><Icon name="arrow-left-right" /> {t('Chuyển quỹ')}</button></div>
      <div className="card">
        <p className="big-num"><span className="muted">{t('Tổng 4 quỹ')}</span><b>{vnd(data.funds.reduce((s, f) => s + f.balance, 0))}</b></p>
      </div>
      <div className="card rows">
        {data.funds.map((f) => (
          <button key={f.id} onClick={() => setOpen(f)}>
            <Icon name={FUND_ICON[f.kind]} />
            <span className="grow"><b>{FUND_LABEL[f.kind]}</b><small>{t`Đầu kỳ ${vnd(f.opening)}, vào ${vnd(f.got)}, ra ${vnd(f.spent)}`}</small></span>
            <span className={'amount' + (f.balance < 0 ? ' text-red' : '')}>{vnd(f.balance)}</span>
            <Icon name="chevron-right" />
          </button>
        ))}
      </div>
      <p className="muted small">{t('Máy POS và app giao hàng giữ tiền vài ngày rồi mới trả về ngân hàng. Khi tiền về, bấm Chuyển quỹ và ghi phí nếu có.')}</p>
      {open === 'transfer' && <TransferSheet {...props} funds={data.funds} />}
      {open?.id && <AdjustSheet {...props} fund={open} />}
    </div>
  );
}

function TransferSheet({ funds, branchId, onClose, onDone }) {
  const by = (k) => funds.find((f) => f.kind === k).id;
  const [v, setV] = useState({ from_id: by('pos'), to_id: by('bank'), amount: '', fee: '', date: todayVN(), note: '' });
  const set = (k) => (x) => setV({ ...v, [k]: x?.target ? x.target.value : x });
  return (
    <FormSheet title={t('Chuyển quỹ')} dirty={!!v.amount} onClose={onClose} onDone={onDone} onSave={() => api('/money/transfers', { method: 'POST', body: { ...v, branch_id: branchId } })}>
      <FundField label={t('Từ quỹ')} funds={funds} value={v.from_id} onChange={set('from_id')} />
      <FundField label={t('Đến quỹ')} funds={funds} value={v.to_id} onChange={set('to_id')} />
      <Field label={t('Số tiền chuyển (đ)')}><MoneyInput value={v.amount} required onChange={set('amount')} /></Field>
      <Field label={t('Phí bị trừ (đ)')} hint={v.fee ? t`Quỹ đến nhận ${vnd(v.amount - v.fee)}` : t('Để trống nếu không có')}><MoneyInput value={v.fee} onChange={set('fee')} /></Field>
      <DayField value={v.date} onChange={set('date')} />
      <Field label={t('Ghi chú')}><input value={v.note} maxLength={200} onChange={set('note')} /></Field>
    </FormSheet>
  );
}

function AdjustSheet({ fund: f, branchId, onClose, onDone }) {
  const [balance, setBalance] = useState('');
  const [how, setHow] = useState(f.got || f.spent ? 'diff' : 'opening');
  const diff = Number(balance) - f.balance;
  return (
    <FormSheet title={FUND_LABEL[f.kind]} dirty={balance !== ''} onClose={onClose} onDone={onDone} saveLabel={t('Sửa số dư')} onSave={() => api(`/money/funds/${f.id}/adjust`, { method: 'POST', body: { branch_id: branchId, balance: Number(balance), how } })}>
      <p className="big-num"><span className="muted">{t('Số dư trên sổ')}</span><b>{vnd(f.balance)}</b></p>
      <Field label={t('Tiền thật đang có (đ)')} hint={balance !== '' && diff !== 0 && (diff > 0 ? t`Dư ${vnd(diff)} so với sổ` : t`Thiếu ${vnd(-diff)} so với sổ`)}><MoneyInput value={balance} required onChange={setBalance} /></Field>
      <Picks
        label={t('Phần lệch do đâu')} value={how} onPick={setHow}
        options={[['opening', t('Số đầu kỳ chưa đúng'), t('chỉ sửa số dư, không vào lãi lỗ')], ['diff', t('Thừa hoặc thiếu khi kiểm tiền'), t('ghi thành khoản thu hoặc chi')]]}
      />
    </FormSheet>
  );
}
