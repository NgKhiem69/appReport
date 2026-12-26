// Mảnh ghép dùng chung cho Sổ tồn kho, Chấm công, Tài chính: viết số tiền, ô nhập tiền, chọn quỹ, chọn khoảng ngày, tab trong trang
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, dateVN, todayVN } from './api.js';
import { Field, useSave } from './Form.jsx';
import { Icon } from './Icon.jsx';
import DateInput from './DateInput.jsx';
import Sheet from './Sheet.jsx';
import { t } from './lang/index.js';
import './book.css';

export const vnd = (n) => Math.round(n || 0).toLocaleString('vi-VN') + 'đ';
export const num = (n, digits = 2) => Number(n || 0).toLocaleString('vi-VN', { maximumFractionDigits: digits });
/** Số ngắn cho chỗ hẹp: 1.250.000 → "1,3tr" */
export const short = (n) => (Math.abs(n) >= 1e9 ? num(n / 1e9, 1) + t('tỷ') : Math.abs(n) >= 1e6 ? num(n / 1e6, 1) + t('tr') : Math.abs(n) >= 1e3 ? num(n / 1e3, 0) + 'k' : num(n, 0));

export const FUND_LABEL = { cash: t('Tiền mặt tại quầy'), bank: t('Ngân hàng'), pos: t('Máy POS / thẻ'), app: t('App giao hàng') };
export const FUND_ICON = { cash: 'cash-stack', bank: 'bank', pos: 'credit-card', app: 'bicycle' };

const CHANGED = 'book-changed';
/** Vừa ghi xong từ nút dấu cộng: báo cho mọi phần đang hiện số tiền, số kho tải lại */
export const bookChanged = () => window.dispatchEvent(new Event(CHANGED));
export function useBookChanged(reload) {
  useEffect(() => {
    window.addEventListener(CHANGED, reload);
    return () => window.removeEventListener(CHANGED, reload);
  }, [reload]);
}

/** Tải dữ liệu của trang: { data, err, reload }. path = null thì chờ */
export function useLoad(path) {
  const [state, setState] = useState({ data: null, err: '' });
  const last = useRef(path);
  last.current = path;
  const reload = useCallback(
    () =>
      path &&
      api(path)
        .then((data) => last.current === path && setState({ data, err: '' }))
        .catch((e) => last.current === path && setState({ data: null, err: e.message })),
    [path],
  );
  useEffect(() => {
    setState({ data: null, err: '' });
    reload();
  }, [reload]);
  useBookChanged(reload);
  return { ...state, reload };
}

/** Tab trong trang, nhớ trên địa chỉ (?muc=…) để bấm Quay lại vẫn đúng chỗ. options: [[khóa, nhãn]] */
export function useTab(options) {
  const [params, setParams] = useSearchParams();
  const tab = options.some(([k]) => k === params.get('muc')) ? params.get('muc') : options[0][0];
  const bar = (
    <div className="switch book-tabs">
      {options.map(([k, label]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setParams(k === options[0][0] ? {} : { muc: k }, { replace: true })}>{label}</button>)}
    </div>
  );
  return [tab, bar];
}

/** Ô nhập tiền, tự chấm phần nghìn. value và onChange dùng số (hoặc '' khi trống) */
export function MoneyInput({ value, onChange, ...rest }) {
  return (
    <input
      inputMode="numeric"
      autoComplete="off"
      placeholder="0"
      {...rest}
      value={value === '' || value == null ? '' : Number(value).toLocaleString('vi-VN')}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, '').slice(0, 11);
        onChange(digits ? Number(digits) : '');
      }}
    />
  );
}
/** Ô nhập số lượng, cho số lẻ */
export const QtyInput = ({ value, onChange, ...rest }) => (
  <input type="number" inputMode="decimal" step="any" min="0" autoComplete="off" placeholder="0" {...rest} value={value} onChange={(e) => onChange(e.target.value)} />
);

export const FundField = ({ label = t('Quỹ'), funds, value, onChange }) => (
  <Field label={label}>
    <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {funds.map((f) => <option key={f.id} value={f.id}>{FUND_LABEL[f.kind]}{f.balance !== undefined && ` (${vnd(f.balance)})`}</option>)}
    </select>
  </Field>
);
export const DayField = ({ label = t('Ngày'), value, onChange, ...rest }) => (
  <Field label={label} as="div"><DateInput value={value} max={todayVN()} aria-label={label} onChange={(e) => onChange(e.target.value)} {...rest} /></Field>
);

/** Bảng trượt có form và nút lưu. onSave trả về Promise; lưu xong tự đóng */
export function FormSheet({ title, dirty, onSave, onClose, onDone, saveLabel = t('Lưu'), disabled, children, foot }) {
  const { busy, err, run } = useSave();
  const submit = async (e) => {
    e.preventDefault();
    if (await run(onSave)) onDone();
  };
  return (
    <Sheet title={title} onClose={onClose} dirty={dirty}>
      <form className="sheet-form" onSubmit={submit}>
        {children}
        {err && <div className="error">{err}</div>}
        <button className="btn primary" disabled={busy || disabled}>{busy ? t('Đang lưu…') : saveLabel}</button>
      </form>
      {foot}
    </Sheet>
  );
}

const plus = (day, n) => new Date(new Date(day).getTime() + n * 86400000).toISOString().slice(0, 10);
export const addDays = plus;
const RANGES = [
  ['today', t('Hôm nay'), (d) => [d, d]],
  ['7d', t('7 ngày'), (d) => [plus(d, -6), d]],
  ['month', t('Tháng này'), (d) => [d.slice(0, 8) + '01', d]],
  ['last', t('Tháng trước'), (d) => { const end = plus(d.slice(0, 8) + '01', -1); return [end.slice(0, 8) + '01', end]; }],
  ['quarter', t('Quý này'), (d) => [d.slice(0, 5) + String(Math.floor((d.slice(5, 7) - 1) / 3) * 3 + 1).padStart(2, '0') + '-01', d]],
  ['year', t('Năm nay'), (d) => [d.slice(0, 5) + '01-01', d]],
];
// Chỉ trang Tổng quan có: khoảng dài, máy chủ gom số theo tháng
const LONG = [
  ['5y', t('5 năm'), (d) => [plus(d, -1825), d]],
  ['all', t('Từ trước đến nay'), (d) => [plus(d, -1825), d]], // trang gửi all=, máy chủ tự lấy từ ngày đầu có số
];
export const rangeOf = (key) => { const [from, to] = [...RANGES, ...LONG].find(([k]) => k === key)[2](todayVN()); return { key, from, to }; };

/** Hàng nút chọn khoảng ngày, có thể tự chọn từ ngày – đến ngày. long = thêm 5 năm, từ trước đến nay */
export function RangePicker({ range, onChange, long }) {
  return (
    <div className="range">
      <div className="days">
        {(long ? [...RANGES, ...LONG] : RANGES).map(([k, label]) => <button key={k} type="button" className={'chip' + (range.key === k ? ' on' : '')} aria-pressed={range.key === k} onClick={() => onChange(rangeOf(k))}>{label}</button>)}
        <button type="button" className={'chip' + (range.key === 'own' ? ' on' : '')} aria-pressed={range.key === 'own'} onClick={() => onChange({ ...range, key: 'own' })}>{t('Chọn ngày')}</button>
      </div>
      {range.key === 'own' && (
        <div className="range-own">
          <DateInput value={range.from} max={range.to} aria-label={t('Từ ngày')} onChange={(e) => e.target.value && onChange({ ...range, from: e.target.value })} />
          <span>–</span>
          <DateInput value={range.to} min={range.from} max={todayVN()} aria-label={t('Đến ngày')} onChange={(e) => e.target.value && onChange({ ...range, to: e.target.value })} />
        </div>
      )}
    </div>
  );
}

export const Loading = ({ err }) => (err ? <div className="error">{err}</div> : <div className="muted">{t('Đang tải…')}</div>);
export const Empty = ({ icon, children }) => <div className="card book-empty"><Icon name={icon} /><p>{children}</p></div>;

/** Chia danh sách theo ngày: [[ngày, dòng]] */
export const byDay = (rows) => [...Map.groupBy ? Map.groupBy(rows, (r) => r.date) : rows.reduce((m, r) => m.set(r.date, [...(m.get(r.date) || []), r]), new Map())];
export const DayHead = ({ date }) => <h2 className="section">{date === todayVN() ? t('Hôm nay') : dateVN(date)}</h2>;
