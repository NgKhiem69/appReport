// Tóm tắt chốt ca: két dự kiến, két đếm được, chênh lệch
import { Icon } from '../../../core/Icon.jsx';
import { money, toNum } from './fmt.js';

/** Phép tính két hiện rõ từng dòng: đầu ca + tiền mặt + thu khác − chi − nộp = phải có, so với đếm được */
export default function Summary({ m }) {
  const v = (k) => toNum(m[k]);
  const lines = [
    ['+', 'Tiền đầu ca', v('opening_cash')],
    ['+', 'Tiền mặt bán được', v('cash_sales')],
    ['+', 'Thu khác', v('other_income')],
    ['−', 'Chi trong ca', v('expenses')],
    ['−', 'Nộp / rút két', v('cash_moved')],
  ];
  const ready = v('opening_cash') != null && v('cash_sales') != null;
  const expected = ready
    ? v('opening_cash') + v('cash_sales') + (v('other_income') || 0) - (v('expenses') || 0) - (v('cash_moved') || 0)
    : null;
  const counted = v('closing_cash');
  const diff = expected != null && counted != null ? counted - expected : null;
  const cls = diff == null ? '' : diff === 0 ? 'good' : 'bad';

  return (
    <div className={'summary card ' + cls}>
      <div className="summary-title">
        <Icon name="calculator" /> Két phải có bao nhiêu?
      </div>
      {lines.map(([op, label, val]) =>
        val || op === '+' ? (
          <div key={label} className="sline">
            <span className="op">{op}</span>
            <span className="grow">{label}</span>
            <span>{money(val)}</span>
          </div>
        ) : null,
      )}
      <div className="sline total">
        <span className="op">=</span>
        <span className="grow">Két phải có</span>
        <b>{money(expected)}</b>
      </div>
      <div className="sline">
        <span className="op" />
        <span className="grow">Đếm thực tế</span>
        <b>{money(counted)}</b>
      </div>
      {diff != null && (
        <div className="verdict">
          {diff === 0 ? (
            <>
              <Icon name="check-circle-fill" /> Két KHỚP
            </>
          ) : (
            <>
              <Icon name="exclamation-triangle-fill" /> Két {diff < 0 ? 'THIẾU' : 'THỪA'} {money(Math.abs(diff))} đ
            </>
          )}
        </div>
      )}
      {diff == null && <div className="muted small">Nhập tiền đầu ca, tiền mặt bán được và tiền đếm thực tế để xem két có khớp không.</div>}
    </div>
  );
}
