import { useState } from 'react';
import { ROLE_LABEL, STAFF_ROLES, WEEKDAYS } from '../../../core/api.js';

export default function SlotForm({ initial, onSave, onCancel }) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const toggleDay = (d) => setV({ ...v, weekdays: v.weekdays.includes(d) ? v.weekdays.replace(d, '') : v.weekdays + d });

  const save = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await onSave({ ...v, deadline_min: Number(v.deadline_min), late_min: Number(v.late_min) });
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <form className="form-grid" onSubmit={save}>
      <div className="span2">
        <label>Tên khung</label>
        <input value={v.name} onChange={set('name')} placeholder="vd Pha chế đầu ca" />
      </div>
      <div>
        <label>Vai trò phụ trách</label>
        <select value={v.role} onChange={set('role')}>
          {STAFF_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label>Giờ bắt đầu</label>
        <input type="time" value={v.start_time} onChange={set('start_time')} />
      </div>
      <div>
        <label>Hạn nộp (phút sau giờ bắt đầu)</label>
        <input type="number" min="1" value={v.deadline_min} onChange={set('deadline_min')} />
      </div>
      <div>
        <label>Nhận trễ thêm (phút)</label>
        <input type="number" min="0" value={v.late_min} onChange={set('late_min')} />
      </div>
      <div className="span2">
        <label>Ngày trong tuần</label>
        <div className="days">
          {WEEKDAYS.map(([d, l]) => (
            <button type="button" key={d} className={'chip' + (v.weekdays.includes(d) ? ' on' : '')} onClick={() => toggleDay(d)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <label className="span2 check">
        <input type="checkbox" checked={!!v.cash_close} onChange={(e) => setV({ ...v, cash_close: e.target.checked ? 1 : 0 })} />
        Kèm form chốt ca thu ngân (tiền + sổ đồ khô)
      </label>
      {err && <div className="error span2">{err}</div>}
      <div className="span2 seg">
        <button className="btn primary">Lưu khung</button>
        {onCancel && (
          <button type="button" className="btn ghost" onClick={onCancel}>
            Hủy
          </button>
        )}
      </div>
    </form>
  );
}
