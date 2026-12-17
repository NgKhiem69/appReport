// Trang Kết nối Zalo: đăng nhập bằng QR, chọn nhóm Zalo cho chi nhánh, bật các loại tin
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../core/api.js';
import { Icon, ERR, Msg } from '../../core/Icon.jsx';

const STATUS = {
  disconnected: ['Chưa kết nối', 'gray'],
  connecting: ['Đang kết nối…', 'yellow'],
  qr: ['Chờ quét mã QR', 'yellow'],
  scanned: ['Đã quét, chờ xác nhận', 'yellow'],
  connected: ['Đã kết nối', 'green'],
  error: ['Lỗi', 'red'],
};
const KIND = { open: 'Mở khung', remind: 'Nhắc trễ', missed: 'Bỏ lỡ', result: 'Kết quả duyệt', test: 'Tin thử', manual: 'Gửi lại' };
const time = (iso) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

function BranchCard({ b, groups, connected, reload }) {
  const [v, setV] = useState(b);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setV(b), [b]);
  const dirty = JSON.stringify(v) !== JSON.stringify(b);

  const run = async (fn, okText) => {
    setBusy(true);
    setMsg('');
    try {
      await fn();
      setMsg(okText);
      reload();
    } catch (e) {
      setMsg(ERR + e.message);
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(
      () =>
        api('/zalo/branches/' + b.id, {
          method: 'PUT',
          body: {
            group_id: v.zalo_group_id,
            group_name: v.zalo_group_name,
            zalo_notify_open: v.zalo_notify_open,
            zalo_notify_remind: v.zalo_notify_remind,
            zalo_notify_result: v.zalo_notify_result,
            zalo_notify_cash: v.zalo_notify_cash,
            zalo_notify_stock: v.zalo_notify_stock,
          },
        }),
      'Đã lưu.',
    );

  const toggle = (k) => setV({ ...v, [k]: !v[k] });
  const known = groups.some((g) => g.id === v.zalo_group_id);

  return (
    <div className="card">
      <h3>{b.name}</h3>
      <label>Nhóm Zalo nhận thông báo</label>
      {connected ? (
        <select
          value={v.zalo_group_id || ''}
          onChange={(e) => {
            const g = groups.find((x) => x.id === e.target.value);
            setV({ ...v, zalo_group_id: g?.id || null, zalo_group_name: g?.name || null });
          }}
        >
          <option value="">— Không gửi —</option>
          {!known && v.zalo_group_id && <option value={v.zalo_group_id}>{v.zalo_group_name || v.zalo_group_id} (không thấy trong danh sách)</option>}
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name} ({g.total} thành viên)
            </option>
          ))}
        </select>
      ) : (
        <div className="muted">{v.zalo_group_name || 'Chưa chọn'} – kết nối Zalo để chọn nhóm.</div>
      )}
      <label className="check">
        <input type="checkbox" checked={v.zalo_notify_open} onChange={() => toggle('zalo_notify_open')} /> Gửi tin + QR khi đến giờ báo cáo
      </label>
      <label className="check">
        <input type="checkbox" checked={v.zalo_notify_remind} onChange={() => toggle('zalo_notify_remind')} /> Nhắc khi quá hạn chưa nộp, báo khi hết giờ không có báo cáo
      </label>
      <label className="check">
        <input type="checkbox" checked={v.zalo_notify_result} onChange={() => toggle('zalo_notify_result')} /> Báo kết quả duyệt (Đạt / Không đạt + lý do)
      </label>
      <label className="check">
        <input type="checkbox" checked={v.zalo_notify_cash} onChange={() => toggle('zalo_notify_cash')} /> Báo quản lý khi chốt ca thu ngân bị lệch tiền / đồ khô, và khi yêu cầu thu ngân sửa
      </label>
      <label className="check">
        <input type="checkbox" checked={v.zalo_notify_stock} onChange={() => toggle('zalo_notify_stock')} /> Sổ tồn bar / quầy: gửi link mời nhập lúc 23h00 và báo khi sổ có sai sót
      </label>
      <Msg text={msg} />
      <div className="seg">
        <button className="btn primary" disabled={busy || !dirty} onClick={save}>
          Lưu
        </button>
        <button
          className="btn ghost"
          disabled={busy || dirty || !connected || !b.zalo_group_id}
          onClick={() => run(() => api(`/zalo/branches/${b.id}/test`, { method: 'POST' }), 'Đã gửi tin thử vào nhóm.')}
        >
          Gửi tin thử
        </button>
      </div>
    </div>
  );
}

export default function ZaloPage() {
  const [data, setData] = useState(null);
  const [groups, setGroups] = useState([]);
  const [err, setErr] = useState('');

  const load = useCallback(() => api('/zalo/status').then(setData).catch((e) => setErr(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  const st = data?.zalo.status;
  const waiting = ['connecting', 'qr', 'scanned'].includes(st);
  useEffect(() => {
    const t = setInterval(load, waiting ? 2000 : 15000);
    return () => clearInterval(t);
  }, [waiting, load]);

  const loadGroups = useCallback(
    (refresh) =>
      api('/zalo/groups' + (refresh ? '?refresh=1' : ''))
        .then((d) => setGroups(d.groups))
        .catch((e) => setErr(e.message)),
    [],
  );
  useEffect(() => {
    if (st === 'connected') loadGroups(false);
  }, [st, loadGroups]);

  if (!data) return err ? <div className="error">{err}</div> : <div className="muted">Đang tải…</div>;
  const z = data.zalo;
  const [label, color] = STATUS[z.status] || [z.status, 'gray'];
  const act = (path) => api('/zalo/' + path, { method: 'POST' }).then(load).catch((e) => setErr(e.message));

  return (
    <>
      <div className="card">
        <div className="item-head">
          <div className="grow">
            <h3>Tài khoản Zalo gửi tin</h3>
            <span className="badges">
              <span className={'badge ' + color}>{label}</span>
              {z.account?.name && <span className="badge gray">{z.account.name}</span>}
            </span>
          </div>
          {data.can_login && (
            <div className="seg">
              {(z.status === 'disconnected' || z.status === 'error') && (
                <button className="btn primary" onClick={() => act('login')}>
                  Lấy mã QR đăng nhập
                </button>
              )}
              {waiting && (
                <button className="btn ghost" onClick={() => act('cancel')}>
                  Hủy
                </button>
              )}
              {(z.status === 'connected' || z.has_saved_session) && (
                <button
                  className="btn danger"
                  onClick={() => confirm('Đăng xuất tài khoản Zalo khỏi hệ thống? Tin tự động sẽ dừng.') && act('logout')}
                >
                  Đăng xuất
                </button>
              )}
            </div>
          )}
        </div>
        {z.error && <div className="error">{z.error}</div>}
        {z.status === 'qr' && z.qrImage && (
          <div className="zalo-qr">
            <img src={z.qrImage} alt="QR đăng nhập Zalo" />
            <div className="muted small">Mở Zalo trên điện thoại của tài khoản bot → biểu tượng quét QR → quét mã này.</div>
          </div>
        )}
        {z.status === 'scanned' && <div className="ok">{z.scannedBy} đã quét – bấm xác nhận đăng nhập trên điện thoại.</div>}
        {!data.can_login && z.status !== 'connected' && <div className="muted small">Nhờ tài khoản Quản trị đăng nhập Zalo.</div>}
        <p className="muted small">
          <Icon name="exclamation-triangle" /> Dùng tài khoản Zalo cá nhân qua thư viện không chính thức: có thể bị Zalo khóa. Nên dùng một số điện thoại riêng
          cho bot, và tài khoản đó phải ở trong các nhóm chi nhánh.
        </p>
      </div>

      <div className="toolbar">
        <h2 className="section grow">Nhóm nhận thông báo theo chi nhánh</h2>
        {st === 'connected' && (
          <button className="btn small ghost" onClick={() => loadGroups(true)}>
            <Icon name="arrow-clockwise" /> Tải lại danh sách nhóm
          </button>
        )}
      </div>
      {err && <div className="error">{err}</div>}
      <div className="grid2">
        {data.branches.map((b) => (
          <BranchCard key={b.id} b={b} groups={groups} connected={st === 'connected'} reload={load} />
        ))}
      </div>

      <h2 className="section">Nhật ký gửi tin (50 tin gần nhất)</h2>
      {!data.logs.length ? (
        <div className="card muted">Chưa gửi tin nào.</div>
      ) : (
        <div className="card">
          {data.logs.map((l) => (
            <div key={l.id} className="log-row">
              <span className={'badge ' + (l.ok ? 'green' : 'red')}>{l.ok ? 'OK' : 'Lỗi'}</span>
              <span className="muted small">{time(l.created_at)}</span>
              <span className="badge gray">{KIND[l.kind] || l.kind}</span>
              <span className="grow small">
                {l.branch_name}
                {l.slot_name && ` · ${l.slot_name}`}
                {l.error && <span className="text-red"> – {l.error}</span>}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
