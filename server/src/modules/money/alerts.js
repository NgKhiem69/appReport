// Điều cần để ý của 1 chi nhánh. Trang Tài chính và Sổ tồn kho hiện ngay, chuông báo mỗi sáng 1 lần
import { q } from '../../core/db.js';
import { num, vnd } from '../../core/book.js';
import { vnDateStr } from '../../core/time.js';
import { notifyOnce } from '../notifications/service.js';
import { balances } from './funds.js';
import { debtsOf } from './debts.js';
import { metrics, addDays } from './report.js';

export const settingsOf = (branchId) => {
  q.run('INSERT OR IGNORE INTO book_settings (branch_id) VALUES (?)', branchId);
  return q.get('SELECT revenue_goal, cogs_pct, labor_pct, low_cash, expiry_days FROM book_settings WHERE branch_id = ?', branchId);
};

const names = (list) => list.slice(0, 5).join(', ') + (list.length > 5 ? '…' : '');
const vnDay = (d) => d.split('-').reverse().join('/');

/** Kho: ai làm kho cũng thấy */
export function stockAlerts(branchId, today = vnDateStr()) {
  const out = [];
  const rows = q.all('SELECT name, unit, qty, min_qty, expiry FROM ingredients WHERE branch_id = ? AND active = 1 ORDER BY name', branchId);
  const limit = addDays(today, settingsOf(branchId).expiry_days);
  const low = rows.filter((i) => i.min_qty > 0 && i.qty <= i.min_qty);
  const old = rows.filter((i) => i.expiry && i.expiry <= limit && i.qty > 0);
  if (low.length) out.push({ key: 'low', title: 'Nguyên liệu sắp hết', body: names(low.map((i) => `${i.name} (${num(i.qty)} ${i.unit})`)) });
  if (old.length) out.push({ key: 'expiry', title: 'Nguyên liệu sắp hết hạn', body: names(old.map((i) => `${i.name} (${vnDay(i.expiry)})`)) });
  return out;
}

/** Tiền: chỉ quản trị. day = ngày xét doanh thu */
export function moneyAlerts(branchId, day, today = vnDateStr()) {
  const s = settingsOf(branchId);
  const out = [];
  const m = metrics(branchId, day, day);
  const pct = (n) => Math.round((n / m.revenue) * 1000) / 10;
  if (m.revenue && m.revenue < s.revenue_goal) out.push({ key: 'goal', title: 'Doanh thu chưa đạt mục tiêu', body: `${vnDay(day)}: ${vnd(m.revenue)} / ${vnd(s.revenue_goal)}` });
  if (m.revenue && pct(m.cogs) > s.cogs_pct) out.push({ key: 'cogs', title: 'Giá vốn cao', body: `${vnDay(day)}: ${num(pct(m.cogs))}% / ${s.cogs_pct}%` });
  if (m.revenue && pct(m.labor) > s.labor_pct) out.push({ key: 'labor', title: 'Chi phí lương cao', body: `${vnDay(day)}: ${num(pct(m.labor))}% / ${s.labor_pct}%` });
  const cash = balances(branchId).find((f) => f.kind === 'cash');
  if (s.low_cash && cash.balance < s.low_cash) out.push({ key: 'cash', title: 'Tiền mặt sắp hết', body: `${vnd(cash.balance)} / ${vnd(s.low_cash)}` });
  const due = debtsOf(branchId).filter((d) => d.left > 0 && d.due && d.due <= today);
  if (due.length) out.push({ key: 'debt', title: 'Công nợ đến hạn', body: names(due.map((d) => `${d.partner} (${vnd(d.left)})`)) });
  return out;
}

/** Gọi mỗi phút: từ 8 giờ sáng, mỗi chi nhánh báo 1 lần trong ngày. Doanh thu xét ngày hôm qua */
export function alertTick(now = new Date()) {
  const today = vnDateStr(now);
  if (new Date(now.getTime() + 7 * 3600000).getUTCHours() < 8) return;
  if (q.get("SELECT value FROM meta WHERE key = 'book_alerts'")?.value === today) return;
  for (const b of q.all('SELECT id, name FROM branches')) {
    const send = (list, audience, link) => {
      for (const a of list) notifyOnce({ ref: `book:${a.key}:${b.id}:${today}`, audience, branchId: b.id, category: 'so_sach', title: `${a.title} · ${b.name}`, body: a.body, link });
    };
    send(stockAlerts(b.id, today), 'manager', '/so-ton-kho');
    send(moneyAlerts(b.id, addDays(today, -1), today), 'role:admin', '/tai-chinh');
  }
  q.run("INSERT INTO meta (key, value) VALUES ('book_alerts', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", today);
}
