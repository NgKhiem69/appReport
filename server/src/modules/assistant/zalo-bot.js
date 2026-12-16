// Trợ lý AI trên Zalo: nhân viên đã liên kết nhắn riêng cho tài khoản bot, hoặc @nhắc bot trong nhóm.
// Chỉ trả lời người có trong danh sách nhân viên (đã liên kết bằng mã 6 số). Người lạ nhắn riêng: nhắc cách liên kết
// tối đa 1 lần/ngày. Giới hạn số câu/giờ dùng chung với hộp chat trong app.
import { ThreadType } from 'zca-js';
import { q } from '../../core/db.js';
import { userDto } from '../../core/auth.js';
import { onIncomingMessage, sendText, ownId, setListening } from '../zalo/client.js';
import { ask, linkByCode } from './service.js';

const HINT = 'Chào bạn! Mình là trợ lý AI của quán, chỉ trả lời nhân viên đã liên kết. Mở app → nút 💬 → "Liên kết Zalo", rồi gửi mã 6 số cho mình nhé.';
const hinted = new Map(); // uid → lần nhắc gần nhất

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
    const u = linkByCode(code[1], uid);
    return reply(u ? `Đã liên kết Zalo với tài khoản ${u.name}. Giờ bạn cứ nhắn câu hỏi cho mình nhé!` : 'Mã không đúng hoặc đã hết hạn (mã dùng trong 15 phút). Lấy mã mới trong app nhé.');
  }

  const row = q.get('SELECT * FROM users WHERE zalo_uid = ? AND active = 1', uid);
  if (!row) {
    const last = hinted.get(uid) || 0;
    if (Date.now() - last > 86400000) {
      hinted.set(uid, Date.now());
      return reply(HINT);
    }
    return;
  }
  try {
    const r = await ask(userDto(row), text, { channel: 'zalo', zalo: { thread: m.threadId, group: isGroup } });
    return reply(r.answer);
  } catch (e) {
    return reply(e.message);
  }
}
