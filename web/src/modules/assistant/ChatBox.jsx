// Hộp chat hỏi đáp với trợ lý AI (mở từ nút robot trên thanh trên cùng)
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, hhmm } from '../../core/api.js';
import { Icon } from '../../core/Icon.jsx';
import { t } from '../../core/lang/index.js';
import './assistant.css';

// Nút hiện theo ngôn ngữ đang chọn, còn câu gửi đi luôn là tiếng Việt vì tài liệu của trợ lý viết bằng tiếng Việt
const SUGGEST = ['Ca này tôi còn khung nào chưa nộp?', 'Sổ tồn ghi thế nào?', 'Xuất âm là sao?', 'Làm sao xin sửa sổ đã khóa?'];

function ZaloLink({ info, reload }) {
  const [code, setCode] = useState(null);
  const [err, setErr] = useState('');
  if (!info?.bot_enabled) return null;
  if (info.linked) {
    return (
      <div className="chat-zalo">
        <Icon name="check2-circle" /> {t('Đã liên kết Zalo – nhắn')} {info.bot_name || t('bot của quán')} {t('để hỏi.')}{' '}
        <button className="link" onClick={() => api('/assistant/zalo-link', { method: 'DELETE' }).then(reload)}>{t('Hủy liên kết')}</button>
      </div>
    );
  }
  return (
    <div className="chat-zalo">
      {code ? (
        <>{t('Nhắn mã')} <b className="chat-code">{code}</b> {t('cho Zalo')} <b>{info.bot_name || t('của quán')}</b> {t('trong 15 phút để liên kết.')}</>
      ) : (
        <button className="link" onClick={() => api('/assistant/zalo-link', { method: 'POST' }).then((d) => setCode(d.code)).catch((e) => setErr(e.message))}>
          <Icon name="link-45deg" /> {t('Liên kết Zalo để hỏi AI ngay trên Zalo')}
        </button>
      )}
      {err && <span className="error"> {err}</span>}
    </div>
  );
}

/** Hộp chat trợ lý AI. Layout giữ trạng thái mở / đóng vì nút mở nằm trên thanh trên cùng */
export default function ChatBox({ open, setOpen }) {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const end = useRef(null);

  const load = () => api('/assistant').then(setData).catch((e) => setErr(e.message));
  // Thông báo "quản lý đã trả lời" mở hộp chat bằng ?chat=1
  useEffect(() => {
    if (params.get('chat') === '1') {
      setOpen(true);
      params.delete('chat');
      setParams(params, { replace: true });
    }
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (open) load();
  }, [open]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [data, busy, open]);

  const send = async (q) => {
    const msg = (q ?? text).trim();
    if (!msg || busy) return;
    setErr('');
    setBusy(true);
    setText('');
    setData((d) => ({ ...d, messages: [...(d?.messages || []), { id: 'tmp', role: 'user', text: msg, created_at: new Date().toISOString() }] }));
    try {
      const r = await api('/assistant/ask', { method: 'POST', body: { text: msg } });
      setData((d) => ({ ...d, messages: r.messages }));
    } catch (e) {
      setErr(e.message);
      load();
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    if (!confirm(t('Xóa lịch sử trò chuyện của bạn?'))) return;
    await api('/assistant/history', { method: 'DELETE' });
    load();
  };

  return (
    <>
      {open && (
        <div className="chat-panel" role="dialog" aria-label={t('Trợ lý AI')}>
          <div className="chat-head">
            <Icon name="robot" />
            <div className="grow">
              <b>{t('Trợ lý AI')}</b>
              <small>{data?.ai_enabled === false ? t('AI đang tắt – câu hỏi sẽ chuyển quản lý') : t('Hỏi về công việc, cách dùng app')}</small>
            </div>
            {data?.messages?.length > 0 && (
              <button className="icon-btn" title={t('Xóa lịch sử')} onClick={clear}><Icon name="trash" /></button>
            )}
            <button className="icon-btn" title={t('Đóng')} onClick={() => setOpen(false)}><Icon name="x-lg" /></button>
          </div>
          <div className="chat-body">
            {!data ? (
              <div className="muted small">{t('Đang tải…')}</div>
            ) : (
              <>
                {!data.messages.length && (
                  <div className="chat-empty">
                    <p>{t('Chào bạn! Mình trả lời các thắc mắc về ca làm, báo cáo ảnh, sổ tồn, chốt ca… Câu nào mình chưa rõ sẽ chuyển cho quản lý.')}</p>
                    <div className="chat-suggest">
                      {SUGGEST.map((s) => <button key={s} onClick={() => send(s)}>{t(s)}</button>)}
                    </div>
                  </div>
                )}
                {data.messages.map((m) => (
                  <div key={m.id} className={'msg ' + m.role}>
                    <div className="bubble">
                      {m.text}
                      {m.escalated && <div className="msg-tag"><Icon name="forward" /> {t('Đã chuyển quản lý')}{m.answered ? t(' · đã trả lời') : ''}</div>}
                    </div>
                    <small>{m.channel === 'zalo' ? 'Zalo · ' : ''}{hhmm(m.created_at)}</small>
                  </div>
                ))}
                {busy && <div className="msg assistant"><div className="bubble typing"><span /><span /><span /></div></div>}
              </>
            )}
            <div ref={end} />
          </div>
          {err && <div className="error chat-err">{err}</div>}
          <ZaloLink info={data?.zalo} reload={load} />
          <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <textarea
              rows={1}
              placeholder={t('Nhập câu hỏi…')}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            />
            <button className="btn primary" disabled={busy || !text.trim()} aria-label={t('Gửi')}><Icon name="send-fill" /></button>
          </form>
        </div>
      )}
    </>
  );
}
