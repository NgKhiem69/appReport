// 1 món trong sổ tồn: tồn đầu + nhập − xuất (tự tính) = tồn cuối, báo lỗi
import { Icon } from '../../core/Icon.jsx';
import { cleanNum, exportNegative, exportOf, fmt, isDone, openingWrong, toNum } from './calc.js';

function Num({ value, onChange, label, bad, editable, placeholder = '–' }) {
  if (!editable) return <b className={'ln-val' + (bad ? ' bad' : '')}>{value === '' || value == null ? '–' : fmt(toNum(value))}</b>;
  return (
    <input
      className={'ln-num' + (bad ? ' bad' : '')}
      inputMode="decimal"
      aria-label={label}
      placeholder={placeholder}
      value={value ?? ''}
      onChange={(e) => onChange(cleanNum(e.target.value))}
    />
  );
}

/**
 * 1 món: Tồn đầu (tự lấy hôm trước) + Nhập − Xuất (tự tính) = Tồn cuối.
 * Nhân viên chỉ ghi Nhập và Tồn cuối. editOpening: ngày đầu chưa có sổ trước, hoặc quản lý sửa.
 */
export default function LineCard({ line: l, set, editable, editOpening, flagged }) {
  const oBad = openingWrong(l);
  const xBad = exportNegative(l);
  const x = exportOf(l);
  return (
    <div className={'ln' + (oBad || xBad || flagged ? ' bad' : isDone(l) ? ' done' : '')}>
      <div className="ln-name">
        <b>{l.name}</b>
        {l.brand && <small>{l.brand}</small>}
      </div>
      <div className="ln-cols">
        <label>
          <small>Tồn đầu</small>
          <Num label="Tồn đầu" value={l.opening} bad={oBad} editable={editable && editOpening} onChange={(v) => set('opening', v)} />
        </label>
        <span className="ln-op">+</span>
        <label>
          <small>Nhập</small>
          <Num label="Nhập" value={l.imported} editable={editable} placeholder="0" onChange={(v) => set('imported', v)} />
        </label>
        <span className="ln-op">−</span>
        <label className="ln-auto">
          <small>Xuất (tự tính)</small>
          <b className={'ln-val' + (xBad ? ' bad' : '')}>{fmt(x)}</b>
        </label>
        <span className="ln-op">=</span>
        <label>
          <small>Tồn cuối</small>
          <Num label="Tồn cuối" value={l.closing} bad={xBad} editable={editable} onChange={(v) => set('closing', v)} />
        </label>
      </div>
      {(oBad || xBad) && (
        <div className="ln-hint">
          {oBad && (
            <span>
              <Icon name="exclamation-circle" /> Tồn cuối hôm trước là <b>{fmt(l.prev_closing)}</b>
            </span>
          )}
          {xBad && (
            <span>
              <Icon name="exclamation-circle" /> Tồn cuối nhiều hơn tồn đầu + nhập – quên ghi Nhập hoặc đếm sai?
            </span>
          )}
        </div>
      )}
    </div>
  );
}
