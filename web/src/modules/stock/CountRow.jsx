// Khối đếm hàng dùng chung cho sổ tồn bar, sổ tồn quầy và đồ khô của thu ngân
import { Icon } from '../../core/Icon.jsx';
import { t } from '../../core/lang/index.js';

/** Bấm Enter (nút "Tiếp" trên bàn phím điện thoại) thì nhảy sang ô số kế tiếp */
function toNextInput(e) {
  if (e.key !== 'Enter' || !e.target.matches('.ct-num')) return;
  e.preventDefault();
  const all = [...document.querySelectorAll('.ct-num')];
  all[all.indexOf(e.target) + 1]?.focus();
}

/** Một nhóm món. used: tên cột app tự tính ("Xuất" hoặc "Bán") */
export function CountGroup({ title, used, children }) {
  return (
    <section className="card ct-group" onKeyDown={toNextInput}>
      <header className="ct-head"><h3>{title}</h3><span>{t('Tồn đầu')}</span><span>{t('Nhập')}</span><span>{t('Tồn cuối')}</span><span>{used}</span></header>
      {children}
    </section>
  );
}

function Cell({ label, name, value, onChange, bad, placeholder = '', className = '' }) {
  return (
    <label className={'ct-cell ' + className + (bad ? ' bad' : '')}>
      <small>{label}</small>
      {onChange ? (
        <input className="ct-num" inputMode="decimal" enterKeyHint="next" autoComplete="off" aria-label={`${label}, ${name}`} placeholder={placeholder} value={value ?? ''} onChange={(e) => onChange(e.target.value)} onFocus={(e) => e.target.select()} />
      ) : (
        <b>{value === '' || value == null ? '–' : value}</b>
      )}
    </label>
  );
}

/**
 * Một món: Tồn đầu + Nhập − Tồn cuối = Xuất (hoặc Bán).
 * edit = { opening, imported, closing }: hàm đổi số của từng ô, không có hàm thì ô chỉ để xem.
 * hints = [{ text, warn }]: dòng nhắc bên dưới món.
 */
export function CountRow({ name, brand, opening, imported, closing, used, usedLabel, edit = {}, bad = {}, tone = '', hints = [] }) {
  return (
    <div className={`ct-row ${tone} ${edit.opening ? 'open-edit' : ''}`}>
      <div className="ct-name"><b>{name}</b>{brand && <small>{brand}</small>}</div>
      <Cell label={t('Tồn đầu')} name={name} value={opening} bad={bad.opening} onChange={edit.opening} className="ct-open" />
      <Cell label={t('Nhập')} name={name} value={imported} onChange={edit.imported} placeholder="0" />
      <Cell label={t('Tồn cuối')} name={name} value={closing} bad={bad.used} onChange={edit.closing} />
      <Cell label={usedLabel} name={name} value={used} bad={bad.used} className="ct-used" />
      {hints.map((h) => <p key={h.text} className={'ct-hint' + (h.warn ? ' warn' : '')}><Icon name="exclamation-circle" /> {h.text}</p>)}
    </div>
  );
}
