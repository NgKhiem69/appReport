// 10 ô số tiền của 1 kỳ. Dùng chung cho Tổng quan (cộng các chi nhánh) và Lãi lỗ (1 chi nhánh, có so với kỳ trước)
import { Link, useLocation } from 'react-router-dom';
import { Icon } from '../../core/Icon.jsx';
import { vnd, num } from '../../core/book.jsx';
import { t } from '../../core/lang/index.js';

/** "tăng 12% so với kỳ trước" */
function change(now, before) {
  if (!before) return t('kỳ trước chưa có số');
  const p = ((now - before) / Math.abs(before)) * 100;
  return Math.abs(p) < 0.5 ? t('bằng kỳ trước') : p > 0 ? t`tăng ${num(p, 0)}% so với kỳ trước` : t`giảm ${num(-p, 0)}% so với kỳ trước`;
}
const minus = (n) => (n < 0 ? 'text-red' : '');

/** money: { now, before?, funds: { cash, bank, pos, app }, stock, payable, goal } */
export default function Figures({ money: { now: m, before, funds, stock, payable, goal } }) {
  const { pathname } = useLocation();
  const total = funds.cash + funds.bank + funds.pos + funds.app;
  const share = (n) => (m.revenue ? t`${num((n / m.revenue) * 100, 1)}% doanh thu` : t('chưa có doanh thu'));
  const than = (k) => before && change(m[k], before[k]);
  const list = [
    ['/thu-chi', 'graph-up-arrow', t('Doanh thu'), m.revenue, [goal > 0 && t`mục tiêu mỗi ngày ${vnd(goal)}`, than('revenue') || (!goal && t('tiền bán hàng'))]],
    ['/mon', 'pie-chart', t('Giá vốn'), m.cogs, [share(m.cogs)]],
    ['/tai-chinh', 'award', t('Lợi nhuận gộp'), m.gross, [m.revenue ? t`biên gộp ${num((m.gross / m.revenue) * 100, 1)}%` : t('doanh thu trừ giá vốn'), than('gross')], minus(m.gross)],
    ['/tai-chinh', 'activity', m.profit < 0 ? t('Lỗ') : t('Lãi'), m.profit, [t('sau chi phí, hao hụt, lương'), than('profit')], minus(m.profit) || (m.profit ? 'text-green' : '')],
    ['/thu-chi', 'receipt', t('Chi phí'), m.expense, [t('không gồm nhập hàng')]],
    ['/cham-cong?muc=thang', 'people', t('Lương theo giờ công'), m.labor, [m.revenue > 0 && share(m.labor), t`đã trả ${vnd(m.payroll)}`]],
    ['/so-ton-kho?muc=lich-su', 'truck', t('Tiền nhập hàng'), m.purchases, [t('thành hàng trong kho')]],
    ['/so-ton-kho', 'box-seam', t('Hàng trong kho'), stock, [payable > 0 ? t`còn nợ phải trả ${vnd(payable)}` : t('giá trị lúc này')]],
    ['/quy', 'cash-stack', t('Tiền mặt tại quầy'), funds.cash, [t`chờ POS và app trả ${vnd(funds.pos + funds.app)}`], minus(funds.cash)],
    ['/quy', 'bank', t('Ngân hàng'), funds.bank, [t`tổng 4 quỹ ${vnd(total)}`], minus(funds.bank)],
  ];
  return (
    <div className="figures ten-figures">
      {list.map(([to, icon, label, value, notes, tone]) => {
        const inside = (
          <>
            <small><Icon name={icon} /> {label}</small>
            <b className={tone}>{vnd(value)}</b>
            {notes.filter(Boolean).map((n) => <small key={n}>{n}</small>)}
          </>
        );
        return to === pathname ? <div key={label} className="card figure">{inside}</div> : <Link key={label} to={to} className="card figure">{inside}</Link>;
      })}
    </div>
  );
}
