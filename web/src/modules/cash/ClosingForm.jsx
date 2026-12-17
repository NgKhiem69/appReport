// Form chốt ca thu ngân: nhập tiền theo bước, đếm két, sổ đồ khô, kiểm tra lỗi ngay khi gõ, gửi
import { useEffect, useRef, useState } from 'react';
import { api } from '../../core/api.js';
import { Icon, ERR, Msg } from '../../core/Icon.jsx';
import MoneySteps from './form/MoneySteps.jsx';
import Summary from './form/Summary.jsx';
import StockCards from './form/StockCards.jsx';
import IssuesBox from './form/IssuesBox.jsx';
import { toNum } from './form/fmt.js';

export { money } from './form/fmt.js';

/**
 * Form chốt ca thu ngân: tiền theo từng bước + sổ đồ khô dạng thẻ + kiểm tra lỗi ngay khi nhập.
 * onChange(closing) được gọi sau khi lưu / gửi để trang cha cập nhật.
 */
export default function ClosingForm({ code, closing, canEdit, isManager, onChange }) {
  const [m, setM] = useState({});
  const [items, setItems] = useState([]);
  const [note, setNote] = useState('');
  const [counts, setCounts] = useState(null);
  const [countMode, setCountMode] = useState(false);
  const [live, setLive] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const timer = useRef();

  useEffect(() => {
    setM(Object.fromEntries(Object.entries(closing.money).map(([k, v]) => [k, v ?? ''])));
    setItems(closing.items.map((it) => ({ ...it, opening: it.opening ?? '', imported: it.imported ?? '', actual: it.actual ?? '' })));
    setNote(closing.note || '');
    setCounts(closing.cash_counts);
    setCountMode(!!closing.cash_counts);
    setLive(null);
  }, [closing]);

  const lockOpening = !isManager && closing.has_previous;
  const buildBody = () => ({
    money: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, toNum(v)])),
    items: items.map((it) => ({ id: it.id, opening: toNum(it.opening), imported: toNum(it.imported), actual: toNum(it.actual) })),
    note,
    cash_counts: countMode ? counts : null,
  });

  // Kiểm tra lỗi ngay khi gõ (chờ 0,6 giây sau lần gõ cuối)
  useEffect(() => {
    if (!canEdit || !Object.keys(m).length) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      api(`/cash/${code}/check`, { method: 'POST', body: buildBody() })
        .then(setLive)
        .catch(() => {});
    }, 600);
    return () => clearTimeout(timer.current);
  }, [m, items, note, canEdit]); // eslint-disable-line react-hooks/exhaustive-deps

  const issues = canEdit ? live?.issues : closing.issues;
  const mismatch = canEdit ? live?.mismatch : closing.mismatch;
  const hasError = issues?.some((i) => i.level === 'error');

  // kind: 'save' (lưu nháp) | 'submit' (gửi chốt ca)
  const act = async (kind) => {
    if (kind === 'submit') {
      if (hasError && !note.trim()) {
        setMsg(ERR + 'Phiếu còn lệch – ghi lý do vào ô ghi chú rồi mới gửi (hoặc sửa lại số).');
        return;
      }
      if (!confirm(hasError ? 'Phiếu còn lệch. Vẫn gửi cho quản lý?' : 'Gửi chốt ca? Sau khi gửi bạn không sửa được nữa.')) return;
    }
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
  const lockedOpening = (it) => lockOpening && closing.items.find((x) => x.id === it.id)?.opening != null;

  return (
    <div className="closing-form">
      <MoneySteps
        m={m}
        setField={(k, v) => setM((x) => ({ ...x, [k]: v }))}
        editable={canEdit}
        lockOpening={lockOpening}
        counts={canEdit ? counts : closing.cash_counts}
        setCounts={setCounts}
        denoms={closing.denoms}
        countMode={countMode}
        setCountMode={setCountMode}
      />

      <Summary m={m} />

      <section className="step card">
        <header>
          <span className={'step-no' + (items.length && items.every((it) => it.actual !== '') ? ' done' : '')}>
            <Icon name="box-seam" />
          </span>
          <div>
            <b>Sổ đồ khô</b>
            <small>Tồn đầu + Nhập − Bán = Tồn cuối · sai / thiếu sẽ báo quản lý</small>
          </div>
        </header>
        <StockCards items={items} setItem={setItem} editable={canEdit} lockedOpening={lockedOpening} issues={issues} />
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
      </section>

      <IssuesBox
        issues={issues}
        mismatch={mismatch}
        ai={canEdit ? null : closing.ai_note}
        aiStatus={canEdit ? null : closing.ai_status}
        editCount={closing.edit_count}
        forManager={isManager && !canEdit}
      />

      {canEdit ? (
        <div className="card">
          <textarea
            placeholder={hasError ? 'Lý do lệch (bắt buộc) – vd: trả thiếu tiền thối 36.000đ' : 'Ghi chú (nếu có) – vd: lý do chi, ai rút tiền két'}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="seg">
            <button className="btn" disabled={busy} onClick={() => act('save')}>
              <Icon name="floppy" /> Lưu nháp
            </button>
            <button className="btn primary grow" disabled={busy} onClick={() => act('submit')}>
              <Icon name="send" /> {busy ? 'Đang gửi…' : closing.status === 'submitted' ? 'Cập nhật chốt ca' : 'Gửi chốt ca'}
            </button>
          </div>
          <Msg text={msg} />
        </div>
      ) : (
        closing.note && (
          <div className="card small">
            <b>Ghi chú của thu ngân:</b> {closing.note}
          </div>
        )
      )}
    </div>
  );
}
