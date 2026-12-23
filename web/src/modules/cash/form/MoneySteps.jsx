// Phần tiền của phiếu chốt ca, chia 4 bước: két đầu ca → doanh thu → thu chi khác → đếm két
import { useState } from 'react';
import { Icon } from '../../../core/Icon.jsx';
import MoneyField from './MoneyField.jsx';
import CashCounter from './CashCounter.jsx';
import { STEPS, money, sum } from './fmt.js';
import { t } from '../../../core/lang/index.js';

const filled = (v) => v !== '' && v != null;

export default function MoneySteps({ m, setField, editable, lockOpening, counts, setCounts, denoms, countMode, setCountMode }) {
  const [openOther, setOpenOther] = useState(false);

  const onCounts = (c) => {
    setCounts(c);
    setField('closing_cash', String(denoms.reduce((a, d) => a + d * (Number(c?.[d]) || 0), 0)));
  };
  const field = ({ k, label, help, count }) => {
    const locked = k === 'opening_cash' && lockOpening;
    return <MoneyField key={k} label={label} help={locked && editable ? t('Tự lấy từ két cuối ca trước') : help} count={count} value={m[k]} onChange={editable && !locked && ((v) => setField(k, v))} />;
  };

  return STEPS.map((st, i) => {
    const any = st.fields.some((f) => filled(m[f.k]) && Number(m[f.k]) !== 0);
    const done = st.key === 'other' ? any : st.fields.every((f) => f.optional || filled(m[f.k]));
    const folded = st.key === 'other' && !any && !openOther; // ca nào cũng ít khi có thu chi khác nên thu gọn sẵn
    return (
      <section key={st.key} className="step card">
        <header>
          <span className={'step-no' + (done ? ' done' : '')}>{done ? <Icon name="check-lg" /> : i + 1}</span>
          <h3 className="grow">{st.title}</h3>
          {folded && (editable ? <button type="button" className="btn small" onClick={() => setOpenOther(true)}>{t('Có phát sinh')}</button> : <span className="muted">{t('Không có')}</span>)}
        </header>
        {st.key === 'count' && editable && (
          <div className="switch mode">
            <button type="button" aria-pressed={!countMode} onClick={() => setCountMode(false)}>{t('Nhập tổng')}</button>
            <button type="button" aria-pressed={countMode} onClick={() => setCountMode(true)}>{t('Đếm từng tờ')}</button>
          </div>
        )}
        {st.key === 'count' && (editable ? countMode : counts) && <CashCounter denoms={denoms} counts={counts} onChange={onCounts} editable={editable} />}
        {!folded && !(st.key === 'count' && countMode && editable) && st.fields.map(field)}
        {st.key === 'sales' && <div className="step-total">{t('Tổng doanh thu')} <b>{money(sum(m.cash_sales, m.transfer, m.delivery_app))} đ</b></div>}
      </section>
    );
  });
}
