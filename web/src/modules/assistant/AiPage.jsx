// Trang Trợ lý AI (quản lý): trả lời câu AI chưa biết, kiến thức riêng của quán, bật AI trên Zalo (quản trị)
import { useEffect, useState } from 'react';
import { api } from '../../core/api.js';
import { useAuth, isAdmin } from '../../core/App.jsx';
import { Toggle, useSave } from '../../core/Form.jsx';
import Escalation from './Escalation.jsx';
import Knowledge from './Knowledge.jsx';
import { t } from '../../core/lang/index.js';
import './ai-page.css';

const BOT_WARNING =
  t('Bật AI tự trả lời tin nhắn trên Zalo?\n\n- Chỉ trả lời nhân viên đã liên kết, trong nhóm chỉ khi được @nhắc.\n- Zalo bot dùng tài khoản cá nhân (không chính thức): trả lời tự động nhiều có thể bị Zalo khóa tài khoản.\n- Mở Zalo Web (chat.zalo.me) bằng tài khoản bot sẽ làm ngắt phần nghe tin nhắn.');

export default function AiPage() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const [questions, setQuestions] = useState(null);
  const [items, setItems] = useState(null);
  const [state, setState] = useState(null);
  const [branches, setBranches] = useState([]);
  const [err, setErr] = useState('');

  const loadItems = () => api('/assistant/knowledge').then((d) => setItems(d.items)).catch((e) => setErr(e.message));
  useEffect(() => {
    api('/assistant/escalations').then((d) => setQuestions(d.items)).catch((e) => setErr(e.message));
    loadItems();
    api('/assistant').then(setState).catch((e) => setErr(e.message));
    if (admin) api('/branches').then((d) => setBranches(d.branches)).catch((e) => setErr(e.message));
  }, [admin]);

  return (
    <>
      {err && <div className="error">{err}</div>}
      {state && !state.ai_enabled && (
        <div className="notice warn">{t('Chưa có khóa Gemini nên AI đang tắt. App chỉ tìm trong kiến thức của quán, không thấy thì chuyển câu hỏi cho bạn.')}</div>
      )}
      <div className="ai-page">
        <section>
          <h2 className="section">{t('Câu hỏi chờ bạn trả lời')}{questions?.length > 0 && <small>{t`${questions.length} câu`}</small>}</h2>
          {!questions ? (
            !err && <div className="muted">{t('Đang tải…')}</div>
          ) : !questions.length ? (
            <div className="card muted">{t('Không có câu nào đang chờ.')}</div>
          ) : (
            questions.map((q) => <Escalation key={q.id} question={q} onDone={(list) => { setQuestions(list); loadItems(); }} />)
          )}
        </section>
        <section className="ai-knowledge">{items && <Knowledge items={items} setItems={setItems} branches={branches} admin={admin} />}</section>
        {admin && state && <ZaloBot state={state} setState={setState} />}
      </div>
    </>
  );
}

function ZaloBot({ state, setState }) {
  const { busy, err, run } = useSave();
  const z = state.zalo;
  const toggle = (on) => {
    if (on && !confirm(BOT_WARNING)) return;
    run(async () => {
      const next = await api('/assistant/settings', { method: 'PUT', body: { zalo_bot: on } });
      setState({ ...state, ...next });
    });
  };
  return (
    <section>
      <h2 className="section">{t('Trên Zalo')}</h2>
      <div className="card ai-bot">
        <Toggle on={z.bot_enabled} disabled={busy} onChange={toggle}>{t('AI tự trả lời tin nhắn Zalo của nhân viên đã liên kết')}</Toggle>
        {err && <div className="error">{err}</div>}
        {z.bot_enabled && (z.bot_online ? (
          <p className="text-green">{t('Đang nghe tin nhắn bằng Zalo')} {z.bot_name || ''}.</p>
        ) : (
          <p className="text-red">{t('Chưa nghe được tin nhắn. Kiểm tra trang Kết nối Zalo xem đã đăng nhập chưa.')}</p>
        ))}
        <p className="muted">{t('Mỗi người tối đa')} {state.max_per_hour} {t('câu một giờ, tính chung app và Zalo.')}</p>
      </div>
    </section>
  );
}
