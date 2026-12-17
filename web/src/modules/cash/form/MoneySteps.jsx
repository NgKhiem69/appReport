// Các bước nhập tiền: két đầu ca → doanh thu → chi / nộp → két cuối ca
import { Icon } from '../../../core/Icon.jsx';
import MoneyField from './MoneyField.jsx';
import CashCounter from './CashCounter.jsx';
import { STEPS, money, sum } from './fmt.js';

/** Phần tiền chia 4 bước: két đầu ca → doanh thu → thu/chi → đếm két */
export default function MoneySteps({ m, setField, editable, lockOpening, counts, setCounts, denoms, countMode, setCountMode }) {
  const totalSales = sum(m.cash_sales, m.transfer, m.delivery_app);
  const done = (st) => st.fields.every(([k, , , , , optional]) => optional || st.key === 'other' || (m[k] !== '' && m[k] != null));

  const onCounts = (c) => {
    setCounts(c);
    setField('closing_cash', String(denoms.reduce((a, d) => a + d * (Number(c?.[d]) || 0), 0)));
  };

  return (
    <div className="steps">
      {STEPS.map((st, i) => (
        <section key={st.key} className="step card">
          <header>
            <span className={'step-no' + (done(st) ? ' done' : '')}>{done(st) ? <Icon name="check-lg" /> : i + 1}</span>
            <div>
              <b>{st.title}</b>
              <small>{st.hint}</small>
            </div>
          </header>

          {st.key === 'count' && editable && (
            <div className="mode">
              <button type="button" className={countMode ? '' : 'on'} onClick={() => setCountMode(false)}>
                Nhập tổng tiền
              </button>
              <button type="button" className={countMode ? 'on' : ''} onClick={() => setCountMode(true)}>
                Đếm theo mệnh giá
              </button>
            </div>
          )}
          {st.key === 'count' && (countMode || (!editable && counts)) && (
            <CashCounter denoms={denoms} counts={counts} onChange={onCounts} editable={editable} />
          )}

          {st.fields.map(([k, label, icon, help, count]) =>
            st.key === 'count' && countMode && editable ? null : (
              <MoneyField
                key={k}
                label={label}
                icon={icon}
                help={help}
                count={count}
                big={st.key === 'count' || st.key === 'opening'}
                value={m[k]}
                editable={editable}
                locked={k === 'opening_cash' && lockOpening}
                lockText="Tự lấy từ két cuối ca trước"
                onChange={(v) => setField(k, v)}
              />
            ),
          )}

          {st.key === 'sales' && (
            <div className="step-total">
              Tổng doanh thu <b>{money(totalSales)} đ</b>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
