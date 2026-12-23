// Đối chiếu két: két phải có bao nhiêu, đếm được bao nhiêu, khớp hay lệch
import { Icon } from '../../../core/Icon.jsx';
import { cashCheck, money, toNum } from './fmt.js';
import { t } from '../../../core/lang/index.js';

const LINES = [
  ['', t('Tiền đầu ca'), 'opening_cash'],
  ['+', t('Tiền mặt bán được'), 'cash_sales'],
  ['+', t('Thu khác'), 'other_income'],
  ['−', t('Chi trong ca'), 'expenses'],
  ['−', t('Nộp hoặc rút két'), 'cash_moved'],
];

export default function Summary({ m }) {
  const { expected, counted, diff } = cashCheck(m);
  return (
    <section className="card summary">
      <h3>{t('Đối chiếu két')}</h3>
      {LINES.filter(([, , k], i) => i < 2 || toNum(m[k])).map(([op, label, k]) => (
        <div key={k} className="sline"><span>{label}</span><span>{toNum(m[k]) != null && op} {money(m[k])}</span></div>
      ))}
      <div className="sline total"><span>{t('Két phải có')}</span><b>{money(expected)}</b></div>
      <div className="sline"><span>{t('Đếm thực tế')}</span><b>{money(counted)}</b></div>
      {diff == null ? (
        <p className="muted small">{t('Ghi tiền đầu ca, tiền mặt bán được và tiền đếm thực tế để xem két có khớp không.')}</p>
      ) : (
        <div className={'verdict ' + (diff ? 'bad' : 'good')}><Icon name={diff ? 'exclamation-triangle-fill' : 'check-circle-fill'} /> {diff ? t`Két ${diff < 0 ? t('thiếu') : t('thừa')} ${money(Math.abs(diff))} đ` : t('Két khớp')}</div>
      )}
    </section>
  );
}
