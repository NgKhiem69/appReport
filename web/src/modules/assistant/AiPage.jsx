// Trang Trợ lý AI (quản lý): kiến thức cho AI, câu hỏi AI chuyển lên quản lý, bật bot Zalo
import { useEffect, useState } from 'react';
import { api, dateVN, hhmm } from '../../core/api.js';
import { useAuth, isAdmin } from '../../core/App.jsx';
import { Icon } from '../../core/Icon.jsx';
import './assistant.css';

const when = (iso) => `${hhmm(iso)} ${dateVN(iso.slice(0, 10)).slice(0, 5)}`;

/** Câu AI chưa trả lời được: quản lý trả lời (gửi vào hộp chat / Zalo của người hỏi), lưu thành kiến thức */
function Escalation({ e, onDone }) {
  const [text, setText] = useState('');
  const [save, setSave] = useState(true);
  const [title, setTitle] = useState(e.text.slice(0, 60));
  const [err, setErr] = useState('');
  const send = async () => {
    setErr('');
    try {
      const r = await api(`/assistant/escalations/${e.id}/answer`, { method: 'POST', body: { text, save_title: save ? title : '' } });
      onDone(r.items);
    } catch (x) {
      setErr(x.message);
    }
  };
  return (
    <div className="esc">
      <div><b>{e.user_name}</b> <span className="muted small">· {e.branch_name} · {e.channel === 'zalo' ? 'qua Zalo · ' : ''}{when(e.created_at)}</span></div>
      <div>“{e.text}”</div>
      <textarea rows={2} placeholder="Trả lời cho nhân viên…" value={text} onChange={(x) => setText(x.target.value)} />
      <label className="switch-row small">
        <input type="checkbox" checked={save} onChange={(x) => setSave(x.target.checked)} /> Lưu vào kiến thức để AI tự trả lời lần sau, tiêu đề:
      </label>
      {save && <input value={title} onChange={(x) => setTitle(x.target.value)} aria-label="Tiêu đề kiến thức" />}
      {err && <div className="error">{err}</div>}
      <div><button className="btn primary small" disabled={!text.trim()} onClick={send}><Icon name="send" /> Trả lời{e.channel === 'zalo' ? ' (gửi cả Zalo)' : ''}</button></div>
    </div>
  );
}

function KnowledgeForm({ initial, branches, admin, onSave, onCancel }) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState('');
  return (
    <form
      className="card"
      onSubmit={async (e) => {
        e.preventDefault();
        setErr('');
        try {
          await onSave(v);
        } catch (x) {
          setErr(x.message);
        }
      }}
    >
      <input placeholder="Tiêu đề, vd Quy định đồng phục" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} autoFocus />
      <textarea rows={5} placeholder="Nội dung AI cần biết: quy định, giờ giấc, cách xử lý sự cố, số điện thoại cần gọi…" value={v.content} onChange={(e) => setV({ ...v, content: e.target.value })} />
      {admin && branches.length > 0 && (
        <select value={v.branch_id || ''} onChange={(e) => setV({ ...v, branch_id: e.target.value ? Number(e.target.value) : null })}>
          <option value="">Mọi chi nhánh</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      )}
      {err && <div className="error">{err}</div>}
      <div className="seg">
        <button className="btn primary">Lưu</button>
        <button type="button" className="btn ghost" onClick={onCancel}>Hủy</button>
      </div>
    </form>
  );
}

/** Trang Trợ lý AI (quản lý): câu hỏi chuyển lên, kiến thức cho AI, bật AI trên Zalo (quản trị) */
export default function AiPage() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const [esc, setEsc] = useState(null);
  const [items, setItems] = useState([]);
  const [state, setState] = useState(null);
  const [branches, setBranches] = useState([]);
  const [editing, setEditing] = useState(null); // null | 'new' | id
  const [err, setErr] = useState('');

  useEffect(() => {
    api('/assistant/escalations').then((d) => setEsc(d.items)).catch((e) => setErr(e.message));
    api('/assistant/knowledge').then((d) => setItems(d.items)).catch((e) => setErr(e.message));
    api('/assistant').then(setState).catch(() => {});
    if (admin) api('/branches').then((d) => setBranches(d.branches)).catch(() => {});
  }, [admin]);

  const saveK = async (v, id) => {
    const d = await api('/assistant/knowledge' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body: v });
    setItems(d.items);
    setEditing(null);
  };
  const toggleBot = async (on) => {
    if (on && !confirm('Bật AI tự trả lời tin nhắn trên Zalo?\n\n- Chỉ trả lời nhân viên đã liên kết, trong nhóm chỉ khi được @nhắc.\n- Zalo bot dùng tài khoản cá nhân (không chính thức): trả lời tự động nhiều có thể bị Zalo khóa tài khoản.\n- Mở Zalo Web (chat.zalo.me) bằng tài khoản bot sẽ làm ngắt phần nghe tin nhắn.')) return;
    try {
      setState({ ...state, ...(await api('/assistant/settings', { method: 'PUT', body: { zalo_bot: on } })) });
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <div className="ai-page">
      {err && <div className="error">{err}</div>}
      {state && !state.ai_enabled && (
        <div className="notice warn"><Icon name="exclamation-triangle" /> Chưa có khóa Gemini nên AI đang tắt: app chỉ tìm trong kiến thức bên dưới, không thấy thì chuyển quản lý.</div>
      )}

      <div className="card">
        <b><Icon name="question-circle" /> Câu hỏi AI chưa trả lời được {esc?.length ? `(${esc.length})` : ''}</b>
        {!esc ? <div className="muted small">Đang tải…</div> : !esc.length ? <div className="muted small">Không có câu hỏi nào đang chờ.</div> : esc.map((e) => <Escalation key={e.id} e={e} onDone={(list) => { setEsc(list); api('/assistant/knowledge').then((d) => setItems(d.items)); }} />)}
      </div>

      <div className="card">
        <div className="switch-row">
          <b className="grow"><Icon name="book" /> Kiến thức cho AI ({items.length})</b>
          <button className="btn ghost small" onClick={() => setEditing('new')}><Icon name="plus-lg" /> Thêm</button>
        </div>
        <div className="muted small">AI đã biết cách dùng app. Thêm ở đây những gì riêng của quán: quy định, đồng phục, xử lý sự cố, số điện thoại cần gọi, công thức… AI chỉ trả lời theo những gì có ở đây và dữ liệu thật trong app.</div>
        {editing === 'new' && <KnowledgeForm initial={{ title: '', content: '', branch_id: null }} branches={branches} admin={admin} onSave={(v) => saveK(v)} onCancel={() => setEditing(null)} />}
        {items.map((k) =>
          editing === k.id ? (
            <KnowledgeForm key={k.id} initial={k} branches={branches} admin={admin} onSave={(v) => saveK(v, k.id)} onCancel={() => setEditing(null)} />
          ) : (
            <div key={k.id} className="kn-item">
              <div className="grow">
                <b>{k.title}</b> <span className="muted small">· {k.branch_name || 'Mọi chi nhánh'}{k.editor ? ` · ${k.editor}` : ''}</span>
                <p>{k.content}</p>
              </div>
              <button className="icon-btn" title="Sửa" onClick={() => setEditing(k.id)}><Icon name="pencil" /></button>
              <button
                className="icon-btn danger"
                title="Xóa"
                onClick={() => confirm(`Xóa "${k.title}"?`) && api('/assistant/knowledge/' + k.id, { method: 'DELETE' }).then((d) => setItems(d.items)).catch((e) => setErr(e.message))}
              >
                <Icon name="trash" />
              </button>
            </div>
          ),
        )}
      </div>

      {admin && state && (
        <div className="card">
          <b><Icon name="chat-dots" /> AI trả lời trên Zalo (24/7)</b>
          <label className="switch-row">
            <input type="checkbox" checked={state.zalo.bot_enabled} onChange={(e) => toggleBot(e.target.checked)} />
            Bật – nhân viên liên kết Zalo (trong hộp chat 💬) rồi nhắn riêng cho bot, hoặc @nhắc bot trong nhóm
          </label>
          <div className="muted small">
            {state.zalo.bot_enabled
              ? state.zalo.bot_online
                ? `Đang nghe tin nhắn bằng Zalo ${state.zalo.bot_name || ''}.`
                : 'Đã bật nhưng chưa nghe được tin nhắn: kiểm tra trang Kết nối Zalo (cần đăng nhập Zalo).'
              : 'Đang tắt.'}{' '}
            Mỗi người tối đa {state.max_per_hour} câu/giờ (tính chung app + Zalo).
          </div>
        </div>
      )}
    </div>
  );
}
