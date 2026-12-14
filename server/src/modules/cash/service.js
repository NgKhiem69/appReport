// Chốt ca thu ngân: tiền trong ca + sổ đồ khô, gắn với phiên "Thu ngân cuối ca"
import { q, tx } from '../../core/db.js';
import { checkClosing, mismatchOf, recentAverages } from './checks.js';

// Mệnh giá tiền đếm két
export const DENOMS = [500000, 200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000];

export const MONEY_FIELDS = [
  ['opening_cash', 'Tiền đầu ca'],
  ['cash_sales', 'Tiền mặt bán được'],
  ['transfer', 'Chuyển khoản'],
  ['delivery_app', 'App giao hàng'],
  ['other_income', 'Thu khác'],
  ['expenses', 'Chi trong ca'],
  ['discount_bills', 'Giảm giá - số bill'],
  ['discount_amount', 'Giảm giá - số tiền giảm'],
  ['cash_moved', 'Tiền nộp / rút ra khỏi két'],
  ['closing_cash', 'Két cuối ca - tiền ĐẾM THỰC TẾ để lại két'],
];
const KEYS = MONEY_FIELDS.map(([k]) => k);

export const isCashClose = (s) => !!q.get('SELECT cash_close FROM slots WHERE id = ?', s.slot_id)?.cash_close;

const num = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Math.round(Number(String(v).replace(/[^\d-]/g, '')));
  return Number.isFinite(n) ? n : null;
};

/** Lần chốt ca đã nộp gần nhất của chi nhánh, trước phiên này */
function previousClosing(s) {
  return q.get(
    `SELECT c.* FROM cash_closings c
     JOIN sessions ss ON ss.id = c.session_id
     WHERE c.branch_id = ? AND c.status != 'draft' AND ss.opens_at < ?
     ORDER BY ss.opens_at DESC LIMIT 1`,
    s.branch_id, s.opens_at,
  );
}

/** Két dự kiến = đầu ca + tiền mặt bán + thu khác − chi − nộp/rút */
export function expectedCash(c) {
  if (c.opening_cash == null || c.cash_sales == null) return null;
  return c.opening_cash + c.cash_sales + (c.other_income || 0) - (c.expenses || 0) - (c.cash_moved || 0);
}

/** Dữ liệu form chốt ca (đã lưu hoặc gợi ý từ ca trước) */
export function closingDto(s) {
  const saved = q.get('SELECT * FROM cash_closings WHERE session_id = ?', s.id);
  const prev = previousClosing(s);
  const prevStock = prev
    ? Object.fromEntries(q.all('SELECT item_id, actual FROM cash_closing_stock WHERE closing_id = ?', prev.id).map((r) => [r.item_id, r.actual]))
    : {};
  const savedStock = saved
    ? Object.fromEntries(q.all('SELECT * FROM cash_closing_stock WHERE closing_id = ?', saved.id).map((r) => [r.item_id, r]))
    : {};

  // Ca đã gửi: giữ đúng danh sách lúc gửi; chưa gửi: theo danh mục hiện tại
  let items;
  if (Object.keys(savedStock).length && saved.status !== 'draft') {
    items = Object.values(savedStock).sort((a, b) => a.position - b.position).map((r) => ({ id: r.item_id, name: r.item_name, opening: r.opening, imported: r.imported, actual: r.actual }));
  } else {
    items = q.all('SELECT * FROM dry_items WHERE branch_id = ? AND active = 1 ORDER BY position, id', s.branch_id).map((it) => {
      const sv = savedStock[it.id];
      return { id: it.id, name: it.name, opening: sv?.opening ?? prevStock[it.id] ?? null, imported: sv?.imported ?? null, actual: sv?.actual ?? null };
    });
  }
  withSold(items);

  const money = Object.fromEntries(KEYS.map((k) => [k, saved?.[k] ?? null]));
  if (money.opening_cash == null && prev) money.opening_cash = prev.closing_cash;
  const exp = expectedCash(money);
  const issues = checkClosing({ money, items, note: saved?.note, expected_cash: exp, cash_diff: diffOf(money, exp) }, recentAverages(s));
  const ai = saved?.ai_note ? JSON.parse(saved.ai_note) : null;
  return {
    money,
    cash_counts: saved?.cash_counts ? JSON.parse(saved.cash_counts) : null,
    denoms: DENOMS,
    issues,
    mismatch: mismatchOf(issues),
    ai_status: saved?.ai_status || null,
    ai_note: ai,
    fix_deadline: saved?.fix_deadline || null,
    fix_requester_name: saved?.fix_requested_by ? q.get('SELECT name FROM users WHERE id = ?', saved.fix_requested_by)?.name : null,
    edit_count: saved?.edit_count || 0,
    fields: MONEY_FIELDS,
    items,
    note: saved?.note || '',
    expected_cash: exp,
    cash_diff: diffOf(money, exp),
    stock_match: saved?.stock_match ?? null,
    status: saved?.status || 'draft',
    submitted_at: saved?.submitted_at || null,
    submitter_name: saved?.user_id ? q.get('SELECT name FROM users WHERE id = ?', saved.user_id)?.name : null,
    confirmed_at: saved?.confirmed_at || null,
    confirmer_name: saved?.confirmed_by ? q.get('SELECT name FROM users WHERE id = ?', saved.confirmed_by)?.name : null,
    confirm_note: saved?.confirm_note || null,
    has_previous: !!prev,
    saved: !!saved,
    updated_at: saved?.updated_at || null,
  };
}

const diffOf = (m, exp) => (exp != null && m.closing_cash != null ? m.closing_cash - exp : null);
function withSold(items) {
  for (const it of items) it.sold = it.opening != null && it.actual != null ? it.opening + (it.imported || 0) - it.actual : null;
  return items;
}

/** Đếm theo mệnh giá: { "500000": 3, ... } → bỏ ô trống, chỉ nhận mệnh giá hợp lệ */
function readCounts(v) {
  if (!v || typeof v !== 'object') return null;
  const out = {};
  for (const d of DENOMS) {
    const n = num(v[d]);
    if (n != null && n > 0) out[d] = n;
  }
  return Object.keys(out).length ? out : null;
}

/** Đọc + kiểm tra số liệu form (nhân viên: không sửa được số đầu ca nếu đã có ca trước) */
function buildInput(s, body, { lockOpening }) {
  const current = closingDto(s);
  const money = {};
  for (const k of KEYS) money[k] = num(body?.money?.[k]);
  if (lockOpening) money.opening_cash = current.money.opening_cash;
  for (const k of KEYS) if (money[k] != null && money[k] < 0 && k !== 'cash_moved') throw new Error('Số tiền không được âm');

  const input = Object.fromEntries((body?.items || []).map((it) => [Number(it.id), it]));
  const items = current.items.map((it) => {
    const v = input[it.id] || {};
    return {
      ...it,
      opening: lockOpening ? it.opening : num(v.opening),
      imported: num(v.imported),
      actual: num(v.actual),
    };
  });
  for (const it of items) for (const k of ['opening', 'imported', 'actual']) if (it[k] != null && it[k] < 0) throw new Error(`${it.name}: số lượng không được âm`);
  return { current, money, items: withSold(items), note: String(body?.note || '').slice(0, 500), counts: readCounts(body?.cash_counts) };
}

/** Kiểm tra lỗi trên số liệu đang nhập (chưa lưu) – dùng cho cảnh báo ngay khi gõ */
export function previewIssues(s, body, opts) {
  const { money, items, note } = buildInput(s, body, opts);
  const exp = expectedCash(money);
  const issues = checkClosing({ money, items, note, expected_cash: exp, cash_diff: diffOf(money, exp) }, recentAverages(s));
  return { issues, mismatch: mismatchOf(issues), expected_cash: exp, cash_diff: diffOf(money, exp) };
}

/** Lưu form */
export function saveClosing(s, user, body, opts) {
  const { money, items, note, counts } = buildInput(s, body, opts);

  tx(() => {
    let c = q.get('SELECT id FROM cash_closings WHERE session_id = ?', s.id);
    const now = new Date().toISOString();
    if (!c) {
      const ins = q.run('INSERT INTO cash_closings (session_id, branch_id, user_id, updated_at) VALUES (?, ?, ?, ?)', s.id, s.branch_id, user.id, now);
      c = { id: Number(ins.lastInsertRowid) };
    }
    q.run(
      `UPDATE cash_closings SET ${KEYS.map((k) => `${k} = ?`).join(', ')}, note = ?, cash_counts = ?, user_id = ?, updated_at = ? WHERE id = ?`,
      ...KEYS.map((k) => money[k]), note || null, counts ? JSON.stringify(counts) : null, user.id, now, c.id,
    );
    q.run('DELETE FROM cash_closing_stock WHERE closing_id = ?', c.id);
    items.forEach((it, i) =>
      q.run(
        'INSERT INTO cash_closing_stock (closing_id, item_id, item_name, position, opening, imported, actual) VALUES (?, ?, ?, ?, ?, ?, ?)',
        c.id, it.id, it.name, i + 1, it.opening, it.imported, it.actual,
      ),
    );
  });
  return closingDto(s);
}

/** Kiểm tra đủ thông tin trước khi gửi báo cáo; trả về chuỗi lỗi hoặc null */
export function closingMissing(s) {
  const c = closingDto(s);
  if (!c.saved) return 'Chưa nhập chốt ca thu ngân';
  for (const k of ['opening_cash', 'cash_sales', 'transfer', 'closing_cash']) {
    if (c.money[k] == null) return 'Chốt ca: còn thiếu ' + MONEY_FIELDS.find(([x]) => x === k)[1];
  }
  const miss = c.items.filter((it) => it.opening == null || it.actual == null).map((it) => it.name);
  if (miss.length) return 'Sổ đồ khô còn thiếu tồn đầu/thực tế: ' + miss.slice(0, 5).join(', ') + (miss.length > 5 ? '…' : '');
  return null;
}
