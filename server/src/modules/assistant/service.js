// Hỏi đáp với trợ lý AI: lưu lịch sử, giới hạn số câu, chuyển câu AI không trả lời được cho quản lý.
import crypto from 'node:crypto';
import { q } from '../../core/db.js';
import { isManager } from '../../core/auth.js';
import { notify, markHandled } from '../notifications/service.js';
import { userContext, knowledgeText } from './context.js';
import { systemPrompt, generateAnswer } from './ai.js';

export const MAX_PER_HOUR = 30;
const now = () => new Date().toISOString();

function save(userId, role, text, extra = {}) {
  return Number(
    q.run(
      'INSERT INTO ai_chats (user_id, channel, role, text, escalated, zalo_thread, zalo_group, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      userId, extra.channel || 'web', role, text, extra.escalated ? 1 : 0, extra.zaloThread || null, extra.zaloGroup ? 1 : 0, now(),
    ).lastInsertRowid,
  );
}

export const history = (userId, limit = 40) =>
  q.all('SELECT id, channel, role, text, escalated, answered, created_at FROM ai_chats WHERE user_id = ? AND hidden = 0 ORDER BY id DESC LIMIT ?', userId, limit)
    .reverse()
    .map((c) => ({ ...c, escalated: !!c.escalated, answered: !!c.answered }));

export const clearHistory = (userId) => q.run('UPDATE ai_chats SET hidden = 1 WHERE user_id = ?', userId).changes;

const asked = (userId) =>
  q.get("SELECT COUNT(*) AS n FROM ai_chats WHERE user_id = ? AND role = 'user' AND created_at > ?", userId, new Date(Date.now() - 3600000).toISOString()).n;

// Từ đệm / hỏi bỏ qua khi tìm từ khóa
const STOP = new Set('là gì sao vậy thế nào có không thì của cho và với được em anh chị mình tôi bạn ạ nhé ơi này đó khi nào bao nhiêu mấy phải làm cái những các một rồi đã sẽ đang nghĩa'.split(' '));

/** Không có AI: tìm trong kiến thức quản lý soạn theo từ khóa, không thấy thì chuyển quản lý */
function offlineAnswer(user, question) {
  const words = [...new Set(question.toLowerCase().split(/[^\p{L}\p{N}]+/u))].filter((w) => w.length > 1 && !STOP.has(w));
  let best = null;
  for (const k of q.all('SELECT title, content FROM ai_knowledge WHERE branch_id IS NULL OR branch_id = ?', user.branch_id ?? -1)) {
    const text = (k.title + ' ' + k.content).toLowerCase();
    const score = words.filter((w) => text.includes(w)).length;
    if (score >= 2 && (!best || score > best.score)) best = { score, k };
  }
  if (best) {
    const qa = best.k.content.match(/^Hỏi: [\s\S]*?\nTrả lời: ([\s\S]*)$/); // mục lưu từ câu quản lý trả lời
    return { answer: (qa ? qa[1] : `${best.k.title}:\n${best.k.content}`).slice(0, 1500), escalate: false };
  }
  return { answer: 'Trợ lý AI đang tắt nên mình chưa trả lời được. Câu hỏi đã được chuyển cho quản lý.', escalate: true };
}

/**
 * Trả lời 1 câu hỏi. channel: 'web' | 'zalo'. Trả về { answer, escalated }.
 * zalo: { thread, group } để quản lý trả lời lại đúng chỗ.
 */
export async function ask(user, text, { channel = 'web', zalo = null } = {}) {
  const question = String(text || '').trim().slice(0, 1000);
  if (!question) throw new Error('Nhập câu hỏi');
  if (asked(user.id) >= MAX_PER_HOUR) throw new Error(`Bạn đã hỏi ${MAX_PER_HOUR} câu trong 1 giờ qua, đợi chút rồi hỏi tiếp nhé.`);
  const past = history(user.id, 8).map(({ role, text: t }) => ({ role, text: t }));
  const qid = save(user.id, 'user', question, { channel, zaloThread: zalo?.thread, zaloGroup: zalo?.group });

  let out;
  try {
    out = await generateAnswer({ system: systemPrompt({ context: userContext(user), knowledge: knowledgeText(user) }), history: past, question });
  } catch (e) {
    console.error('[trợ lý AI] lỗi', e?.message || e);
    out = { answer: 'Trợ lý AI đang bận, mình đã chuyển câu hỏi cho quản lý.', escalate: true };
  }
  if (!out) out = offlineAnswer(user, question);
  const answer = out.answer || 'Mình chưa trả lời được, đã chuyển câu hỏi cho quản lý.';
  save(user.id, 'assistant', answer, { channel, zaloThread: zalo?.thread, zaloGroup: zalo?.group });

  // Quản lý hỏi mà AI không trả lời được thì không cần chuyển cho chính quản lý
  const escalated = !!out.escalate && !isManager(user);
  if (escalated) {
    q.run('UPDATE ai_chats SET escalated = 1 WHERE id = ?', qid);
    notify({
      ref: 'ask:' + qid, audience: 'manager', branchId: user.branch_id, category: 'hoi_dap',
      title: `${user.name} hỏi (AI chưa trả lời được)`, body: question.slice(0, 200), link: '/tro-ly-ai', needsAction: true,
    });
  }
  return { answer, escalated };
}

/** Câu hỏi AI đã chuyển lên quản lý (chưa / đã trả lời) */
export function escalations(manager, { all = false } = {}) {
  const branch = manager.roles.includes('admin') ? '' : 'AND u.branch_id = ' + Number(manager.branch_id ?? -1);
  return q.all(
    `SELECT c.id, c.text, c.channel, c.answered, c.created_at, u.name AS user_name, b.name AS branch_name,
       (SELECT text FROM ai_chats a WHERE a.user_id = c.user_id AND a.id > c.id AND a.role = 'manager' ORDER BY a.id LIMIT 1) AS reply
     FROM ai_chats c JOIN users u ON u.id = c.user_id LEFT JOIN branches b ON b.id = u.branch_id
     WHERE c.escalated = 1 ${all ? '' : 'AND c.answered = 0'} ${branch} ORDER BY c.id DESC LIMIT 50`,
  ).map((c) => ({ ...c, answered: !!c.answered }));
}

/** Quản lý trả lời câu hỏi đã chuyển lên → vào hộp chat của người hỏi (+ Zalo nếu hỏi qua Zalo) */
export async function answerEscalation(manager, chatId, text, { sendZalo } = {}) {
  const c = q.get('SELECT * FROM ai_chats WHERE id = ? AND escalated = 1', chatId);
  if (!c) throw new Error('Không có câu hỏi này');
  const reply = String(text || '').trim().slice(0, 2000);
  if (!reply) throw new Error('Nhập câu trả lời');
  q.run('UPDATE ai_chats SET answered = 1 WHERE id = ?', c.id);
  save(c.user_id, 'manager', `${manager.name}: ${reply}`, { channel: c.channel, zaloThread: c.zalo_thread, zaloGroup: c.zalo_group });
  markHandled('ask:' + c.id);
  const asker = q.get('SELECT branch_id FROM users WHERE id = ?', c.user_id);
  notify({
    ref: 'ask-reply:' + c.id, audience: 'user:' + c.user_id, branchId: asker?.branch_id, category: 'hoi_dap',
    title: `${manager.name} đã trả lời câu hỏi của bạn`, body: reply.slice(0, 200), link: '?chat=1',
  });
  if (c.channel === 'zalo' && c.zalo_thread && sendZalo) {
    await sendZalo(c.zalo_thread, c.zalo_group, `💬 Trả lời câu hỏi "${c.text.slice(0, 60)}":\n${reply}\n– ${manager.name}`).catch(() => {});
  }
}

// ---- Liên kết Zalo: app cho mã 6 số, nhân viên nhắn mã cho bot ----
export function newLinkCode(userId) {
  const code = String(crypto.randomInt(100000, 1000000));
  q.run('UPDATE users SET zalo_link_code = ?, zalo_link_until = ? WHERE id = ?', code, new Date(Date.now() + 15 * 60000).toISOString(), userId);
  return code;
}

/** Bot nhận mã → gắn tài khoản Zalo (uid) vào nhân viên. Trả về user hoặc null */
export function linkByCode(code, zaloUid) {
  const u = q.get('SELECT * FROM users WHERE zalo_link_code = ? AND zalo_link_until > ? AND active = 1', code, now());
  if (!u) return null;
  q.run('UPDATE users SET zalo_uid = NULL WHERE zalo_uid = ?', zaloUid); // 1 Zalo chỉ gắn 1 người
  q.run('UPDATE users SET zalo_uid = ?, zalo_link_code = NULL, zalo_link_until = NULL WHERE id = ?', zaloUid, u.id);
  return u;
}

export const unlinkZalo = (userId) => q.run('UPDATE users SET zalo_uid = NULL WHERE id = ?', userId);

// ---- Kiến thức cho AI ----
export const listKnowledge = (manager) =>
  q.all(
    `SELECT k.*, b.name AS branch_name, u.name AS editor FROM ai_knowledge k LEFT JOIN branches b ON b.id = k.branch_id
     LEFT JOIN users u ON u.id = k.updated_by ${manager.roles.includes('admin') ? '' : 'WHERE k.branch_id IS NULL OR k.branch_id = ' + Number(manager.branch_id ?? -1)} ORDER BY k.id`,
  );
