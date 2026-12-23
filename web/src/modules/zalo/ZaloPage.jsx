// Trang Kết nối Zalo: tài khoản gửi tin, nhóm nhận tin của từng chi nhánh, nhật ký tin đã gửi
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { useBranch } from '../../core/branch.js';
import BranchPicker from '../../core/BranchPicker.jsx';
import ZaloAccount from './ZaloAccount.jsx';
import BranchNotify from './BranchNotify.jsx';
import SendLog from './SendLog.jsx';
import { t } from '../../core/lang/index.js';
import './zalo.css';

export default function ZaloPage() {
  const branch = useBranch();
  const [data, setData] = useState(null);
  const [groups, setGroups] = useState([]);
  const [err, setErr] = useState('');

  const load = useCallback(() => api('/zalo/status').then(setData).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);

  // Đang chờ quét QR thì hỏi máy chủ mỗi 2 giây, bình thường 15 giây
  const status = data?.zalo.status;
  const waiting = ['connecting', 'qr', 'scanned'].includes(status);
  useEffect(() => {
    const t = setInterval(load, waiting ? 2000 : 15000);
    return () => clearInterval(t);
  }, [waiting, load]);

  const loadGroups = useCallback(
    (refresh) => api('/zalo/groups' + (refresh ? '?refresh=1' : '')).then((d) => setGroups(d.groups)).catch((e) => setErr(e.message)),
    [],
  );
  const connected = status === 'connected';
  useEffect(() => { if (connected) loadGroups(false); }, [connected, loadGroups]);

  if (!data) return err ? <div className="error">{err}</div> : <div className="muted">{t('Đang tải…')}</div>;
  const act = (path) => {
    setErr('');
    api('/zalo/' + path, { method: 'POST' }).then(load).catch((e) => setErr(e.message));
  };

  return (
    <>
      {err && <div className="error">{err}</div>}
      <ZaloAccount zalo={data.zalo} canLogin={data.can_login} waiting={waiting} act={act} />
      <h2 className="section">
        {t('Nhóm nhận tin')}
        {connected && <button className="link" onClick={() => loadGroups(true)}><Icon name="arrow-clockwise" /> {t('Tải lại nhóm')}</button>}
      </h2>
      <div className="branch-row"><BranchPicker branch={branch} /></div>
      <div className="zalo-branches">
        {data.branches.filter((b) => !branch.id || b.id === branch.id).map((b) => <BranchNotify key={b.id} branch={b} groups={groups} connected={connected} reload={load} />)}
      </div>
      <SendLog logs={data.logs} />
    </>
  );
}
