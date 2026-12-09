import { useEffect, useState } from 'react';
import { api } from '../../core/api.js';
import { Icon, ERR, Msg } from '../../core/Icon.jsx';

// Hiển thị số kiểu VN: 2000000 → 2.000.000
export const money = (n) => (n === null || n === undefined || n === '' ? '–' : Number(n).toLocaleString('vi-VN'));
const digits = (v) => String(v ?? '').replace(/[^\d-]/g, '');
const toNum = (v) => (v === '' || v === '-' || v == null ? null : Number(v));
const COUNT_FIELDS = ['discount_bills']; // không phải tiền

function NumInput({ value, onChange, disabled, isMoney = true, placeholder }) {
  const shown = value === '' || value == null ? '' : isMoney && value !== '-' ? Number(value).toLocaleString('vi-VN') : value;
  return (
    <input
      className="num"
      inputMode="numeric"
      value={shown}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(e) => onChange(digits(e.target.value))}
    />
  );
}

/**
 * Form chốt ca thu ngân: tiền trong ca + sổ đồ khô.
 * onChange(closing) được gọi sau khi lưu / gửi để trang cha cập nhật.
 */
export default function ClosingForm({ code, closing, canEdit, isManager, onChange }) {
  const [m, setM] = useState({});
  const [items, setItems] = useState([]);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setM(Object.fromEntries(Object.entries(closing.money).map(([k, v]) => [k, v ?? ''])));
    setItems(closing.items.map((it) => ({ ...it, opening: it.opening ?? '', imported: it.imported ?? '', actual: it.actual ?? '' })));
    setNote(closing.note || '');
  }, [closing]);

  const lockOpening = !isManager && closing.has_previous;
  const val = (k) => toNum(m[k]);
  const expected =
    val('opening_cash') == null || val('cash_sales') == null
      ? null
      : val('opening_cash') + val('cash_sales') + (val('other_income') || 0) - (val('expenses') || 0) - (val('cash_moved') || 0);
  const diff = expected != null && val('closing_cash') != null ? val('closing_cash') - expected : null;

  const buildBody = () => ({
      money: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, toNum(v)])),
      items: items.map((it) => ({ id: it.id, opening: toNum(it.opening), imported: toNum(it.imported), actual: toNum(it.actual) })),
      note,
  });

  // kind: 'save' (lưu nháp) | 'submit' (gửi chốt ca)
  const act = async (kind) => {
    if (kind === 'submit' && !confirm('Gửi chốt ca? Sau khi gửi bạn không sửa được nữa.')) return;
    setBusy(true);
    setMsg('');
    try {
      const d =
        kind === 'submit'
          ? await api(`/cash/${code}/submit`, { method: 'POST', body: buildBody() })
          : await api(`/cash/${code}`, { method: 'PUT', body: buildBody() });
      setMsg(kind === 'submit' ? 'Đã gửi chốt ca. Kế toán sẽ đối chiếu và xác nhận.' : 'Đã lưu nháp.');
      onChange?.(d.closing);
    } catch (e) {
      setMsg(ERR + e.message);
    } finally {
      setBusy(false);
    }
  };

  const setItem = (id, k, v) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, [k]: v } : x)));
  const sold = (it) => {
    const o = toNum(it.opening), a = toNum(it.actual);
    return o == null || a == null ? null : o + (toNum(it.imported) || 0) - a;
  };

  return (
    <>
      <div className="card closing">
        <div className="closing-title">
          <Icon name="cash-stack" /> Chốt ca thu ngân

        </div>
        <div className="money-list">
          {closing.fields.map(([k, label]) => (
            <div key={k} className={'money-row' + (k === 'closing_cash' ? ' strong' : '')}>
              <span>
                {label}
                {k === 'opening_cash' && lockOpening && <small className="muted"> (lấy từ két cuối ca trước)</small>}
              </span>
              {canEdit ? (
                <NumInput
                  value={m[k]}
                  disabled={k === 'opening_cash' && lockOpening}
                  isMoney={!COUNT_FIELDS.includes(k)}
                  onChange={(v) => setM((x) => ({ ...x, [k]: v }))}
                />
              ) : (
                <b>{COUNT_FIELDS.includes(k) ? (closing.money[k] ?? '–') : money(closing.money[k])}</b>
              )}
            </div>
          ))}
        </div>
        <div className={'cash-check ' + (diff == null ? '' : diff === 0 ? 'good' : 'bad')}>
          <div>
            Két dự kiến <small className="muted">(đầu ca + tiền mặt bán + thu khác − chi − nộp/rút)</small>
          </div>
          <b>{money(expected)}</b>
          {diff != null && (
            <div className="cash-diff">
              {diff === 0 ? (
                <>
                  <Icon name="check-circle-fill" /> Két KHỚP
                </>
              ) : (
                <>
                  <Icon name="exclamation-triangle-fill" /> Lệch {diff > 0 ? '+' : ''}
                  {money(diff)} ({diff > 0 ? 'thừa' : 'thiếu'})
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="card closing">
        <div className="closing-title">
          <Icon name="box-seam" /> Sổ đồ khô
        </div>
        <div className="stock-table">
          <div className="stock-row head">
            <span>Món</span>
            <span>Tồn đầu</span>
            <span>Nhập trong ca</span>
            <span>Thực tế</span>
            <span>Đã bán</span>
          </div>
          {items.map((it) => {
            const s = sold(it);
            return (
              <div key={it.id} className="stock-row">
                <span>{it.name}</span>
                {canEdit ? (
                  <>
                    <NumInput isMoney={false} value={it.opening} disabled={lockOpening && closing.items.find((x) => x.id === it.id)?.opening != null} onChange={(v) => setItem(it.id, 'opening', v)} />
                    <NumInput isMoney={false} value={it.imported} onChange={(v) => setItem(it.id, 'imported', v)} />
                    <NumInput isMoney={false} value={it.actual} onChange={(v) => setItem(it.id, 'actual', v)} />
                  </>
                ) : (
                  <>
                    <b>{it.opening ?? '–'}</b>
                    <b>{it.imported || ''}</b>
                    <b>{it.actual ?? '–'}</b>
                  </>
                )}
                <span className={'sold' + (s != null && s < 0 ? ' text-red' : '')}>{s ?? ''}</span>
              </div>
            );
          })}
          {!items.length && <div className="muted small">Chưa có món nào. Quản lý thêm trong “Khung & ảnh mẫu” → Sổ đồ khô.</div>}
        </div>
        {items.some((it) => (sold(it) ?? 0) < 0) && (
          <div className="text-red small">
            <Icon name="exclamation-triangle-fill" /> Có món thực tế nhiều hơn tồn đầu + nhập – kiểm tra lại.
          </div>
        )}
        {closing.stock_match === 1 && (
          <div className="match good">
            <Icon name="check-circle-fill" /> Đồ khô KHỚP
          </div>
        )}
        {closing.stock_match === 0 && (
          <div className="match bad">
            <Icon name="x-circle-fill" /> Đồ khô KHÔNG KHỚP
          </div>
        )}
        {canEdit ? (
          <>
            <textarea placeholder="Ghi chú (nếu có)" value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="seg">
              <button className="btn" disabled={busy} onClick={() => act('save')}>
                <Icon name="floppy" /> Lưu nháp
              </button>
              <button className="btn primary grow" disabled={busy} onClick={() => act('submit')}>
                <Icon name="send" /> {busy ? 'Đang gửi…' : closing.status === 'submitted' ? 'Cập nhật chốt ca' : 'Gửi chốt ca'}
              </button>
            </div>
          </>
        ) : (
          closing.note && <div className="muted small">Ghi chú: {closing.note}</div>
        )}
        <Msg text={msg} />
      </div>
    </>
  );
}
