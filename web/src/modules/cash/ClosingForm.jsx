// Form chốt ca thu ngân: nhập tiền theo bước, đếm két, sổ đồ khô, kiểm tra lỗi ngay khi gõ, gửi
import { useEffect, useRef, useState } from 'react';
import { api } from '../../core/api.js';
import { ERR, Msg } from '../../core/Icon.jsx';
import MoneySteps from './form/MoneySteps.jsx';
import Summary from './form/Summary.jsx';
import StockCards from './form/StockCards.jsx';
import IssueList from '../stock/IssueList.jsx';
import { mismatchLabel } from './shift.js';
import { cashCheck, signed, toNum } from './form/fmt.js';
import { t } from '../../core/lang/index.js';

/** onChange được gọi sau khi lưu / gửi để trang cha tải lại. children: phần xử lý của quản lý, đặt ở cột phụ */
export default function ClosingForm({ code, closing, canEdit, isManager, onChange, children }) {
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
        setMsg(ERR + t('Phiếu còn lệch. Ghi lý do vào ô ghi chú rồi mới gửi, hoặc sửa lại số.'));
        return;
      }
      if (!confirm(hasError ? t('Phiếu còn lệch. Vẫn gửi cho quản lý?') : t('Gửi chốt ca? Sau khi gửi bạn không sửa được nữa.'))) return;
    }
    setBusy(true);
    setMsg('');
    try {
      const d =
        kind === 'submit'
          ? await api(`/cash/${code}/submit`, { method: 'POST', body: buildBody() })
          : await api(`/cash/${code}`, { method: 'PUT', body: buildBody() });
      setMsg(kind === 'submit' ? t('Đã gửi chốt ca. Quản lý sẽ đối chiếu.') : t('Đã lưu nháp.'));
      onChange?.(d.closing);
    } catch (e) {
      setMsg(ERR + e.message);
    } finally {
      setBusy(false);
    }
  };

  const setItem = (id, k, v) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, [k]: v } : x)));
  const lockedOpening = (it) => lockOpening && closing.items.find((x) => x.id === it.id)?.opening != null;

  const { diff } = cashCheck(m);

  return (
    <div className={'book cash-form' + (canEdit ? '' : ' viewing')}>
      <div className="book-main">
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
        <StockCards items={items} setItem={setItem} editable={canEdit} lockedOpening={lockedOpening} issues={issues} match={closing.stock_match} />
      </div>

      <aside className="book-side">
        <Summary m={m} />
        {issues && (
          <div className="issue-part">
            <IssueList
              issues={issues}
              title={mismatch && mismatch !== 'khop' ? t`${mismatchLabel(mismatch, closing.edit_count)}, vì:` : null}
              ai={canEdit ? null : closing.ai_note}
              aiStatus={canEdit ? null : closing.ai_status}
              okText={t('Không thấy chỗ sai.')}
              foot={canEdit && hasError ? t('Kiểm tra lại số. Nếu đúng là lệch, ghi lý do rồi gửi.') : null}
            />
          </div>
        )}
        {canEdit ? (
          <div className="card note-part">
            <label htmlFor="cash-note">{hasError ? t('Lý do lệch (bắt buộc)') : t('Ghi chú (nếu có)')}</label>
            <textarea id="cash-note" rows={2} placeholder={hasError ? t('Vd: trả thiếu tiền thối 36.000đ') : t('Vd: lý do chi, ai rút tiền két')} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        ) : (
          closing.note && <div className="card note-part"><b>{t('Ghi chú của thu ngân:')}</b> {closing.note}</div>
        )}
        {canEdit ? (
          <div className="card sticky-actions book-bar">
            <Msg text={msg} />
            <div className="book-bar-info">
              <b className={diff == null ? 'muted' : diff ? 'text-red' : 'text-green'}>{diff == null ? t('Két chưa đủ số') : diff ? t`Két lệch ${signed(diff)}` : t('Két khớp')}</b>
              <span className="muted">{items.filter((it) => it.actual !== '').length}/{t`${items.length} món`}</span>
            </div>
            <div className="book-bar-btns">
              <button className="btn ghost" disabled={busy} onClick={() => act('save')}>{t('Lưu nháp')}</button>
              <button className="btn primary" disabled={busy} onClick={() => act('submit')}>{busy ? t('Đang gửi…') : closing.status === 'submitted' ? t('Cập nhật phiếu') : t('Gửi chốt ca')}</button>
            </div>
          </div>
        ) : (
          <Msg text={msg} />
        )}
        {children}
      </aside>
    </div>
  );
}
