// File Excel sổ tồn theo tháng: tải về, tổng hợp ngay 1 tháng, xóa dữ liệu tháng (quản trị)
import { useEffect, useState } from 'react';
import { api, getToken } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { t, ts } from '../../core/lang/index.js';

const mmVN = (m) => m.split('-').reverse().join('/');

/** Tải file Excel (cần gửi kèm token nên không dùng link thường) */
async function downloadFile(e) {
  const res = await fetch(`/api/stock/exports/${e.id}/file`, { headers: { Authorization: 'Bearer ' + getToken() } });
  if (!res.ok) throw new Error(ts((await res.json().catch(() => ({}))).error) || t('Không tải được file'));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await res.blob());
  a.download = `so-ton-${e.month}-${e.branch_name}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** File Excel tổng hợp sổ bar + quầy mỗi tháng (quản lý tải về; quản trị tổng hợp ngay 1 tháng đã qua) */
export default function MonthExports({ admin, branchId, onDone }) {
  const [data, setData] = useState(null);
  const [month, setMonth] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api('/stock/exports').then((d) => { setData(d); setMonth((m) => m || d.next_month); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  const run = async () => {
    if (!confirm(t`Tổng hợp sổ bar + quầy tháng ${mmVN(month)} thành file Excel? (Dữ liệu sổ vẫn giữ nguyên)`)) return;
    setBusy(true);
    setErr('');
    try {
      await api('/stock/exports', { method: 'POST', body: { month } });
      await load();
      onDone?.();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const removeData = async (e) => {
    if (!confirm(t`Xóa dữ liệu sổ bar + quầy tháng ${mmVN(e.month)} (${e.branch_name}) khỏi app?\nNên bấm "Tải Excel" trước. File Excel vẫn giữ để tải lại. Sổ ngày cuối cùng được giữ để tháng sau tự lấy tồn đầu. Không khôi phục được.`)) return;
    setErr('');
    try {
      const r = await api(`/stock/exports/${e.id}/data`, { method: 'DELETE' });
      setData((d) => ({ ...d, exports: r.exports }));
      onDone?.();
      alert(t`Đã xóa ${r.removed} sổ của tháng ${mmVN(e.month)}.`);
    } catch (x) {
      setErr(x.message);
    }
  };

  if (!data) return err ? <div className="error">{err}</div> : null;
  const files = branchId ? data.exports.filter((e) => e.branch_id === branchId) : data.exports;
  return (
    <div className="card month-exports">
      <h3>{t('File Excel theo tháng')}</h3>
      <div className="muted small">{t('Ngày 1 hằng tháng, app tự gom sổ bar và sổ quầy của tháng trước thành 1 file. Dữ liệu trong app vẫn giữ nguyên.')}</div>
      {files.map((e) => (
        <div key={e.id} className="file-row">
          <div className="grow">
            {t('Tháng')} <b>{mmVN(e.month)}</b> <span className="muted">· {e.branch_name} · {t`${e.sheet_count} sổ`}{e.removed_count ? t` · đã xóa ${e.removed_count} sổ khỏi app` : ''}</span>
          </div>
          <button className="btn ghost small" onClick={() => downloadFile(e).catch((x) => setErr(x.message))}><Icon name="download" /> {t('Tải Excel')}</button>
          {admin && <button className="btn ghost small danger" onClick={() => removeData(e)}><Icon name="trash" /> {t('Xóa sổ tháng này')}</button>}
        </div>
      ))}
      {!files.length && <div className="muted small">{t('Chưa có file nào.')}</div>}
      {admin && (
        <div className="add-line">
          <input type="month" value={month} max={data.next_month} onChange={(e) => setMonth(e.target.value)} aria-label={t('Tháng')} />
          <button className="btn ghost small" disabled={busy || !month} onClick={run}>{busy ? t('Đang tạo…') : t('Tạo file')}</button>
        </div>
      )}
      {err && <div className="error">{err}</div>}
    </div>
  );
}
