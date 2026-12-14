import { Icon } from '../../core/Icon.jsx';
import { cleanNum, closingWrong, expectedOf, fmt, isDone, openingWrong } from './calc.js';

function Num({ value, onChange, label, bad, editable }) {
  if (!editable) return <b className={'ln-val' + (bad ? ' bad' : '')}>{value === '' || value == null ? '–' : fmt(Number(String(value).replace(',', '.')))}</b>;
  return (
    <input
      className={'ln-num' + (bad ? ' bad' : '')}
      inputMode="decimal"
      aria-label={label}
      placeholder="–"
      value={value ?? ''}
      onChange={(e) => onChange(cleanNum(e.target.value))}
    />
  );
}

/** 1 món: Tồn đầu + Nhập − Xuất → Tồn cuối, tô đỏ khi lệch */
export default function LineCard({ line: l, set, editable, flagged }) {
  const oBad = openingWrong(l);
  const cBad = closingWrong(l);
  const exp = expectedOf(l);
  return (
    <div className={'ln' + (oBad || cBad || flagged ? ' bad' : isDone(l) ? ' done' : '')}>
      <div className="ln-name">
        <b>{l.name}</b>
        {l.brand && <small>{l.brand}</small>}
      </div>
      <div className="ln-cols">
        <label>
          <small>Tồn đầu</small>
          <Num label="Tồn đầu" value={l.opening} bad={oBad} editable={editable} onChange={(v) => set('opening', v)} />
        </label>
        <span className="ln-op">+</span>
        <label>
          <small>Nhập</small>
          <Num label="Nhập" value={l.imported} editable={editable} onChange={(v) => set('imported', v)} />
        </label>
        <span className="ln-op">−</span>
        <label>
          <small>Xuất</small>
          <Num label="Xuất" value={l.exported} editable={editable} onChange={(v) => set('exported', v)} />
        </label>
        <span className="ln-op">→</span>
        <label>
          <small>Tồn cuối</small>
          <Num label="Tồn cuối" value={l.closing} bad={cBad} editable={editable} onChange={(v) => set('closing', v)} />
        </label>
      </div>
      {(oBad || cBad) && (
        <div className="ln-hint">
          {oBad && (
            <span>
              <Icon name="exclamation-circle" /> Tồn cuối hôm trước là <b>{fmt(l.prev_closing)}</b>
            </span>
          )}
          {cBad && (
            <span>
              <Icon name="exclamation-circle" /> Theo sổ phải còn <b>{fmt(exp)}</b>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
