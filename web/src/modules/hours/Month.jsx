// Tổng giờ 1 tháng. Quản trị: tiền lương, đã trả, còn lại; bấm 1 người để đặt mức lương hoặc trả lương
import { useState } from 'react';
import { api, todayVN } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import Sheet from '../../core/Sheet.jsx';
import InfoRows from '../../core/InfoRows.jsx';
import { Field, Picks } from '../../core/Form.jsx';
import { useLoad, vnd, num, Loading, Empty, FormSheet, MoneyInput, FundField, DayField } from '../../core/book.jsx';
import { t } from '../../core/lang/index.js';

const step = (month, n) => { const d = new Date(month + '-15'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
const hoursText = (r) => t`${r.days} ngày, ${num(r.hours)} giờ` + (r.ot ? t`, tăng ca ${num(r.ot)} giờ` : '');

export default function Month({ branchId, admin }) {
  const now = todayVN().slice(0, 7);
  const [month, setMonth] = useState(now);
  const { data, err, reload } = useLoad(`/hours/month?branch_id=${branchId}&month=${month}`);
  const [sheet, setSheet] = useState(null); // { name: 'view' | 'rate' | 'pay', row }
  const rows = data?.rows || [];
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  const props = { row: sheet?.row, branchId, month, onClose: () => setSheet(null), onDone: () => { setSheet(null); reload(); } };
  const noRate = rows.filter((r) => admin && !r.rate && r.hours + r.ot > 0);

  return (
    <>
      <div className="book-top day-nav">
        <button className="round-btn" aria-label={t('Tháng trước')} onClick={() => setMonth(step(month, -1))}><Icon name="chevron-left" /></button>
        <b>{t('Tháng')} {month.split('-').reverse().join('/')}</b>
        <button className="round-btn" aria-label={t('Tháng sau')} disabled={month >= now} onClick={() => setMonth(step(month, 1))}><Icon name="chevron-right" /></button>
      </div>
      {!data ? <Loading err={err} /> : !rows.length ? <Empty icon="people">{t('Chi nhánh chưa có nhân viên nào.')}</Empty> : (
        <>
          {admin && (
            <div className="figures">
              <div className="card"><small>{t('Tổng giờ')}</small><b>{num(sum('hours') + sum('ot'))}</b></div>
              <div className="card"><small>{t('Tiền lương')}</small><b>{vnd(sum('earned'))}</b></div>
              <div className="card"><small>{t('Đã trả')}</small><b>{vnd(sum('paid'))}</b></div>
              <div className="card"><small>{t('Còn phải trả')}</small><b>{vnd(sum('left'))}</b></div>
            </div>
          )}
          {noRate.length > 0 && <div className="notice warn">{t`Chưa đặt mức lương: ${noRate.map((r) => r.name).join(', ')}. Tiền lương đang tính là 0.`}</div>}
          <div className="card rows">
            {rows.map((r) => {
              const body = <span className="grow"><b>{r.name}</b><small>{hoursText(r)}</small></span>;
              if (!admin || !r.user_id) return <div key={r.user_id || r.name}>{body}{admin && <span className="amount">{vnd(r.earned)}</span>}</div>;
              return (
                <button key={r.user_id} onClick={() => setSheet({ name: 'view', row: r })}>
                  {body}
                  <span className="amount">{r.rate ? vnd(r.earned) : t('Chưa có mức')}{r.earned > 0 && <small>{r.left > 0 ? t`còn ${vnd(r.left)}` : r.left < 0 ? t`trả dư ${vnd(-r.left)}` : t('đã trả đủ')}</small>}</span>
                  <Icon name="chevron-right" />
                </button>
              );
            })}
          </div>
        </>
      )}
      {sheet?.name === 'view' && (
        <Sheet title={sheet.row.name} onClose={props.onClose}>
          <p className="big-num"><span className="muted">{t('Còn phải trả')}</span><b>{vnd(sheet.row.left)}</b></p>
          <InfoRows
            rows={[
              ['clock', t('Giờ công'), hoursText(sheet.row)],
              ['tag', t('Mức lương hiện tại'), sheet.row.rate && t`${vnd(sheet.row.rate)} mỗi giờ`],
              ['cash', t('Tiền lương'), vnd(sheet.row.earned)],
              ['check2-circle', t('Đã trả'), vnd(sheet.row.paid)],
            ]}
          />
          <div className="sheet-actions">
            <button className="btn primary" onClick={() => setSheet({ ...sheet, name: 'pay' })}>{t('Trả lương')}</button>
            <button className="btn" onClick={() => setSheet({ ...sheet, name: 'rate' })}>{t('Đặt mức lương')}</button>
          </div>
        </Sheet>
      )}
      {sheet?.name === 'rate' && <RateSheet {...props} />}
      {sheet?.name === 'pay' && <PaySheet {...props} funds={data.funds} />}
    </>
  );
}

function RateSheet({ row, branchId, onClose, onDone }) {
  const [rate, setRate] = useState(row.rate || '');
  const [from, setFrom] = useState(todayVN());
  return (
    <FormSheet title={t('Đặt mức lương')} dirty={rate !== (row.rate || '')} onClose={onClose} onDone={onDone} onSave={() => api('/hours/rates/' + row.user_id, { method: 'PUT', body: { branch_id: branchId, rate, from } })}>
      <Field label={t`Lương mỗi giờ của ${row.name} (đ)`}><MoneyInput value={rate} required onChange={setRate} /></Field>
      <DayField label={t('Áp dụng từ ngày')} value={from} onChange={setFrom} />
      <p className="muted small">{t('Những ngày trước đó giữ mức cũ. Ngày chưa có mức nào thì dùng mức này.')}</p>
    </FormSheet>
  );
}

function PaySheet({ row, branchId, month, funds, onClose, onDone }) {
  const [v, setV] = useState({ kind: 'pay', amount: row.left > 0 ? row.left : '', fund_id: funds[0].id, date: todayVN(), note: '' });
  const set = (k) => (x) => setV({ ...v, [k]: x?.target ? x.target.value : x });
  return (
    <FormSheet title={t`Trả lương ${row.name}`} dirty={false} onClose={onClose} onDone={onDone} saveLabel={t('Ghi đã trả')} onSave={() => api('/hours/pay', { method: 'POST', body: { ...v, advance: v.kind === 'advance', branch_id: branchId, user_id: row.user_id, month } })}>
      <p className="muted sheet-lead">{t`Lương tháng ${month.split('-').reverse().join('/')}, còn phải trả ${vnd(row.left)}. Trang này chỉ ghi sổ, không chuyển tiền thật.`}</p>
      <Picks label={t('Loại')} options={[['pay', t('Trả lương')], ['advance', t('Tạm ứng')]]} value={v.kind} onPick={set('kind')} />
      <Field label={t('Số tiền (đ)')}><MoneyInput value={v.amount} required onChange={set('amount')} /></Field>
      <FundField label={t('Trả bằng')} funds={funds} value={v.fund_id} onChange={set('fund_id')} />
      <DayField value={v.date} onChange={set('date')} />
      <Field label={t('Ghi chú')}><input value={v.note} maxLength={200} onChange={set('note')} /></Field>
    </FormSheet>
  );
}
