// Trợ lý AI trên Zalo: nhân viên đã liên kết nhắn riêng cho tài khoản bot, hoặc @nhắc bot trong nhóm.
// Chỉ trả lời nhân viên đã liên kết bằng mã 6 số. Người lạ (bạn bè, khách nhắn vào tài khoản Zalo này) bot im lặng hoàn toàn,
// trừ khi họ gửi đúng mã liên kết. Giới hạn số câu/giờ dùng chung với hộp chat trong app.
import { ThreadType } from 'zca-js';
import { q } from '../../core/db.js';
import { userDto } from '../../core/auth.js';
import { onIncomingMessage, sendText, ownId, setListening } from '../zalo/client.js';
import { ask, linkByCode } from './service.js';

/** Có ai đang chờ liên kết (vừa lấy mã trong app, còn hạn)? Chỉ khi đó mới báo "mã sai" để không trả lời người lạ. */
const linkPending = () => !!q.get('SELECT 1 FROM users WHERE zalo_link_code IS NOT NULL AND zalo_link_until > ?', new Date().toISOString());

export const botEnabled = () => q.get("SELECT value FROM meta WHERE key = 'ai_zalo'")?.value === '1';

export function setBotEnabled(on) {
  q.run("INSERT OR REPLACE INTO meta (key, value) VALUES ('ai_zalo', ?)", on ? '1' : '0');
  setListening(on);
}

/** Bật khi khởi động server (nếu quản trị đã bật) */
export function initZaloBot() {
  onIncomingMessage(handleZaloMessage);
  setListening(botEnabled());
}

const textOf = (m) => (typeof m.data?.content === 'string' ? m.data.content : '');

export async function handleZaloMessage(m) {
  if (m.isSelf || !botEnabled()) return;
  const isGroup = m.type === ThreadType.Group;
  let text = textOf(m);
  if (!text.trim()) return; // ảnh, sticker… bỏ qua
  const uid = String(m.data.uidFrom);
  const reply = (msg) => sendText(m.threadId, isGroup, msg, isGroup ? m.data : undefined);

  if (isGroup) {
    // Trong nhóm chỉ trả lời khi được @nhắc tên
    const me = ownId();
    const hit = (m.data.mentions || []).find((x) => String(x.uid) === me);
    if (!hit) return;
    text = (text.slice(0, hit.pos) + text.slice(hit.pos + hit.len)).trim();
    if (!text) return;
  }

  // Nhắn mã 6 số để liên kết (chỉ nhắn riêng)
  const code = text.match(/^\s*(?:mã|ma)?\s*(\d{6})\s*$/i);
  if (code && !isGroup) {
    const pending = linkPending();
    const u = linkByCode(code[1], uid);
    if (u) return reply(`Đã liên kết Zalo với tài khoản ${u.name}. Giờ bạn cứ nhắn câu hỏi cho mình nhé!`);
    const known = q.get('SELECT 1 FROM users WHERE zalo_uid = ?', uid);
    if (pending || known) return reply('Mã không đúng hoặc đã hết hạn (mã dùng trong 15 phút). Lấy mã mới trong app nhé.');
    return; // người lạ gửi 6 số bất kỳ: im lặng
  }

  const row = q.get('SELECT * FROM users WHERE zalo_uid = ? AND active = 1', uid);
  if (!row) return; // chưa liên kết: không trả lời
  try {
    const r = await ask(userDto(row), text, { channel: 'zalo', zalo: { thread: m.threadId, group: isGroup } });
    return reply(r.answer);
  } catch (e) {
    return reply(e.message);
  }
}
