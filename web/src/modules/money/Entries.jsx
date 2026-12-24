// Danh sách thu chi theo ngày: ghi bán hàng, thu, chi; xóa; tải file mở bằng Excel; xem ai vừa làm gì
import { useState } from 'react';
import { api, dateVN, hhmm } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import Sheet from '../../core/Sheet.jsx';
import { useSave } from '../../core/Form.jsx';
import { useLoad, useOpenFirst, vnd, FUND_LABEL, Loading, Empty, RangePicker, rangeOf, byDay, DayHead } from '../../core/book.jsx';
import { t, ts } from '../../core/lang/index.js';
import { KIND, CHANNEL_LABEL, catLabel } from './labels.js';
import SaleSheet from './SaleSheet.jsx';
import EntrySheet from './EntrySheet.jsx';
import { downloadCsv } from './csv.js';

const title = (e) => (e.kind === 'income' || e.kind === 'expense' ? catLabel(e.category) : e.kind === 'payroll' ? `${catLabel(e.category)}, ${e.user_name}` : KIND[e.kind][0]);

export default function Entries({ branchId }) {
  const [range, setRange] = useState(() => rangeOf('month'));
  const [kind, setKind] = useState('');
  const first = useOpenFirst();
  const [sheet, setSheet] = useState(first && { name: first }); // { name: 'sale' | 'expense' | 'income' | 'view' | 'log', entry }
  const { data, err, reload } = useLoad(`/money/entries?branch_id=${branchId}&from=${range.from}&to=${range.to}`);
  const { data: money } = useLoad('/money/funds?branch_id=' + branchId);
  const funds = money?.funds;
  const fundName = (id) => FUND_LABEL[funds?.find((f) => f.id === id)?.kind] || '';
  const all = data?.entries || [];
  const list = kind ? all.filter((e) => e.kind === kind) : all;
  const kinds = Object.keys(KIND).filter((k) => all.some((e) => e.kind === k));
  const props = { branchId, funds: funds?.map(({ id, kind }) => ({ id, kind })), entry: sheet?.entry, onClose: () => setSheet(null), onDone: () => { setSheet(null); reload(); } };
  const detail = (e) =>
    [
      e.items.map((i) => `${i.qty} ${i.name}`).join(', '),
      e.channel && CHANNEL_LABEL[e.channel],
      e.kind === 'transfer' ? `${fundName(e.fund_id)} → ${fundName(e.to_fund_id)}` : fundName(e.fund_id),
      e.fee > 0 && t`phí ${vnd(e.fee)}`,
      e.note,
    ].filter(Boolean).join(', ');

  const exportCsv = () =>
    downloadCsv(`thu-chi-${range.from}-${range.to}.csv`, [
      [t('Ngày'), t('Loại'), t('Nội dung'), t('Chi tiết'), t('Tiền vào'), t('Tiền ra'), t('Người ghi')],
      ...list.map((e) => [dateVN(e.date), KIND[e.kind][0], title(e), detail(e), KIND[e.kind][2] > 0 ? e.amount : '', KIND[e.kind][2] < 0 ? e.amount : e.kind === 'transfer' && e.fee ? e.fee : '', e.by_name || '']),
    ]);

  return (
    <>
      <div className="book-top">
        <button className="btn primary" disabled={!funds} onClick={() => setSheet({ name: 'sale' })}><Icon name="plus-lg" /> {t('Bán hàng')}</button>
        <button className="btn" disabled={!funds} onClick={() => setSheet({ name: 'expense' })}><Icon name="dash-lg" /> {t('Chi phí')}</button>
        <button className="btn" disabled={!funds} onClick={() => setSheet({ name: 'income' })}><Icon name="plus-lg" /> {t('Thu khác')}</button>
      </div>
      <RangePicker range={range} onChange={setRange} />
      {kinds.length > 1 && (
        <div className="days filter-row">
          {['', ...kinds].map((k) => <button key={k} className={'chip' + (kind === k ? ' on' : '')} aria-pressed={kind === k} onClick={() => setKind(k)}>{k ? KIND[k][0] : t('Tất cả')}</button>)}
        </div>
      )}
      {!data ? <Loading err={err} /> : !list.length ? <Empty icon="receipt">{t('Chưa có khoản nào trong khoảng ngày này.')}</Empty> : (
        byDay(list).map(([date, rows]) => (
          <section key={date}>
            <DayHead date={date} />
            <div className="card rows">
              {rows.map((e) => {
                const [, icon, sign] = KIND[e.kind];
                return (
                  <button key={e.id} onClick={() => setSheet({ name: 'view', entry: e })}>
                    <Icon name={icon} />
                    <span className="grow"><b>{title(e)}</b><small className="two-lines">{detail(e)}</small></span>
                    <span className={'amount' + (sign > 0 ? ' in' : '')}>{sign > 0 ? '+' : sign < 0 ? '-' : ''}{vnd(e.amount)}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}
      <div className="book-top">
        {list.length > 0 && <button className="btn" onClick={exportCsv}><Icon name="download" /> {t('Tải file Excel (CSV)')}</button>}
        <button className="btn" onClick={() => setSheet({ name: 'log' })}><Icon name="clock-history" /> {t('Ai vừa làm gì')}</button>
      </div>

      {funds && sheet?.name === 'sale' && <SaleSheet {...props} />}
      {funds && (sheet?.name === 'expense' || sheet?.name === 'income') && <EntrySheet {...props} kind={sheet.name} />}
      {sheet?.name === 'view' && <EntryView {...props} title={title(sheet.entry)} detail={detail(sheet.entry)} edit={() => setSheet({ name: sheet.entry.kind, entry: sheet.entry })} />}
      {sheet?.name === 'log' && <LogSheet branchId={branchId} onClose={props.onClose} />}
    </>
  );
}

const DELETE_NOTE = { sale: t('Nguyên liệu đã trừ sẽ trả lại kho.'), purchase: t('Hàng đã nhập sẽ rút khỏi kho.'), debt_in: t('Khoản nợ sẽ tăng lại.'), debt_out: t('Khoản nợ sẽ tăng lại.') };

function EntryView({ entry: e, title: name, detail, edit, branchId, onClose, onDone }) {
  const { busy, err, run } = useSave();
  const remove = async () => {
    if (!confirm([t`Xóa khoản ${vnd(e.amount)}?`, DELETE_NOTE[e.kind]].filter(Boolean).join(' '))) return;
    if (await run(() => api(`/money/entries/${e.id}?branch_id=${branchId}`, { method: 'DELETE' }))) onDone();
  };
  return (
    <Sheet title={name} onClose={onClose}>
      <p className="big-num"><span className="muted">{dateVN(e.date)}</span><b>{vnd(e.amount)}</b></p>
      <p>{detail}</p>
      {e.by_name && <p className="muted small">{t`${e.by_name} ghi`}</p>}
      {err && <div className="error">{err}</div>}
      <div className="sheet-actions">
        {(e.kind === 'income' || e.kind === 'expense') && <button className="btn primary" onClick={edit}><Icon name="pencil" /> {t('Sửa')}</button>}
        <button className="btn danger" disabled={busy} onClick={remove}><Icon name="trash" /> {t('Xóa')}</button>
      </div>
    </Sheet>
  );
}

function LogSheet({ branchId, onClose }) {
  const { data, err } = useLoad('/money/log?branch_id=' + branchId);
  const day = (iso) => new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' }).format(new Date(iso));
  return (
    <Sheet title={t('Ai vừa làm gì')} onClose={onClose}>
      {!data ? <Loading err={err} /> : !data.log.length ? <p className="muted">{t('Chưa có gì.')}</p> : (
        <div className="card rows">
          {data.log.map((x) => <div key={x.id}><span className="grow"><b>{ts(x.action)}</b><small>{x.detail}</small><small>{x.user_name}, {hhmm(x.created_at)} {day(x.created_at)}</small></span></div>)}
        </div>
      )}
    </Sheet>
  );
}
