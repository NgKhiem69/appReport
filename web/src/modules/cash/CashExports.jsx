// File Excel chốt ca theo tháng: quản lý tải về; quản trị tổng hợp ngay 1 tháng đã qua
import { useEffect, useState } from 'react';
import { api, getToken } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';

const mmVN = (m) => m.split('-').reverse().join('/');

/** Tải file Excel (cần gửi kèm token nên không dùng link thường) */
async function downloadFile(e) {
  const res = await fetch(`/api/cash/exports/${e.id}/file`, { headers: { Authorization: 'Bearer ' + getToken() } });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Không tải được file');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await res.blob());
  a.download = `chot-ca-${e.month}-${e.branch_name}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export default function CashExports({ admin, branchId }) {
  const [data, setData] = useState(null);
  const [month, setMonth] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api('/cash/exports').then((d) => { setData(d); setMonth((m) => m || d.next_month); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  const run = async () => {
    if (!confirm(`Tổng hợp chốt ca tháng ${mmVN(month)} thành file Excel? (Phiếu chốt ca vẫn giữ nguyên)`)) return;
    setBusy(true);
    setErr('');
    try {
      await api('/cash/exports', { method: 'POST', body: { month } });
      await load();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!data) return err ? <div className="error">{err}</div> : null;
  // Quản trị đang chọn 1 chi nhánh thì chỉ hiện file của chi nhánh đó
  const list = branchId ? data.exports.filter((e) => e.branch_id === branchId) : data.exports;
  return (
    <div className="card month-exports">
      <b><Icon name="file-earmark-spreadsheet" /> File Excel theo tháng</b>
      <div className="muted small">Sáng ngày 1 hằng tháng app tự tổng hợp các phiếu chốt ca đã gửi của tháng trước thành 1 file Excel (tổng hợp theo ngày, từng ca, sổ đồ khô, đơn xin sửa) và báo lên chuông. Phiếu chốt ca vẫn giữ nguyên trong app.</div>
      {list.map((e) => (
        <div key={e.id} className="item-line">
          <div className="grow">
            Tháng <b>{mmVN(e.month)}</b> <span className="muted">· {e.branch_name} · {e.closing_count} phiếu</span>
          </div>
          <button className="btn ghost small" onClick={() => downloadFile(e).catch((x) => setErr(x.message))}><Icon name="download" /> Tải Excel</button>
        </div>
      ))}
      {!list.length && <div className="muted small">Chưa có file nào.</div>}
      {admin && (
        <div className="item-add">
          <input type="month" value={month} max={data.next_month} onChange={(e) => setMonth(e.target.value)} aria-label="Tháng" />
          <button className="btn ghost small" disabled={busy || !month} onClick={run}><Icon name="magic" /> {busy ? 'Đang tổng hợp…' : 'Tổng hợp ngay'}</button>
        </div>
      )}
      {err && <div className="error">{err}</div>}
    </div>
  );
}
