// API trợ lý AI
//   GET  /api/assistant                       lịch sử chat + trạng thái (AI bật?, Zalo đã liên kết?)
//   POST /api/assistant/ask { text }           hỏi
//   DELETE /api/assistant/history              xóa lịch sử của mình
//   POST /api/assistant/zalo-link  DELETE …    lấy mã liên kết Zalo / hủy liên kết
//   GET|POST /api/assistant/knowledge, PUT|DELETE …/:id     kiến thức cho AI (quản lý)
//   GET  /api/assistant/escalations?all=1      câu AI chuyển lên (quản lý)
//   POST /api/assistant/escalations/:id/answer { text, save_title }   quản lý trả lời (+ lưu vào kiến thức)
//   PUT  /api/assistant/settings { zalo_bot }  bật / tắt AI trả lời trên Zalo (quản trị)
import { Router } from 'express';
import { q } from '../../core/db.js';
import { auth, isAdmin, isManager, canAccessBranch } from '../../core/auth.js';
import { isConnected, isListening, zaloStatus, sendText } from '../zalo/client.js';
import { assistantAiEnabled } from './ai.js';
import { ask, history, clearHistory, newLinkCode, unlinkZalo, listKnowledge, escalations, answerEscalation, MAX_PER_HOUR } from './service.js';
import { botEnabled, setBotEnabled } from './zalo-bot.js';

const r = Router();
r.use(auth);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const managerOnly = (req, res, next) => (isManager(req.user) ? next() : bad(res, 'Chỉ quản lý', 403));

const state = (user) => {
  const u = q.get('SELECT zalo_uid FROM users WHERE id = ?', user.id);
  return {
    ai_enabled: assistantAiEnabled,
    max_per_hour: MAX_PER_HOUR,
    zalo: { linked: !!u?.zalo_uid, bot_enabled: botEnabled(), bot_online: isConnected() && isListening(), bot_name: zaloStatus().account?.name || null },
  };
};

r.get('/', (req, res) => res.json({ messages: history(req.user.id), ...state(req.user) }));

r.post('/ask', async (req, res) => {
  try {
    const out = await ask(req.user, req.body?.text);
    res.json({ ...out, messages: history(req.user.id) });
  } catch (e) {
    bad(res, e.message);
  }
});

r.delete('/history', (req, res) => {
  clearHistory(req.user.id);
  res.json({ messages: [] });
});

r.post('/zalo-link', (req, res) => {
  if (!botEnabled() || !isConnected()) return bad(res, 'Quản trị chưa bật AI trả lời trên Zalo');
  res.json({ code: newLinkCode(req.user.id), minutes: 15, ...state(req.user) });
});
r.delete('/zalo-link', (req, res) => {
  unlinkZalo(req.user.id);
  res.json(state(req.user));
});

// ---- Kiến thức cho AI ----
function readKnowledge(req, res) {
  const title = String(req.body?.title || '').trim().slice(0, 120);
  const content = String(req.body?.content || '').trim().slice(0, 4000);
  if (!title || !content) return bad(res, 'Nhập tiêu đề và nội dung'), null;
  let branchId = req.body?.branch_id ? Number(req.body.branch_id) : null;
  if (!isAdmin(req.user)) branchId = req.user.branch_id; // quản lý chi nhánh soạn cho chi nhánh mình
  return { title, content, branchId };
}

r.get('/knowledge', managerOnly, (req, res) => res.json({ items: listKnowledge(req.user) }));

r.post('/knowledge', managerOnly, (req, res) => {
  const v = readKnowledge(req, res);
  if (!v) return;
  q.run('INSERT INTO ai_knowledge (branch_id, title, content, updated_by, updated_at) VALUES (?, ?, ?, ?, ?)', v.branchId, v.title, v.content, req.user.id, new Date().toISOString());
  res.json({ items: listKnowledge(req.user) });
});

const ownKnowledge = (req, res) => {
  const k = q.get('SELECT * FROM ai_knowledge WHERE id = ?', Number(req.params.id));
  if (!k || (k.branch_id == null ? !isAdmin(req.user) : !canAccessBranch(req.user, k.branch_id))) return bad(res, 'Không sửa được mục này', 404), null;
  return k;
};

r.put('/knowledge/:id', managerOnly, (req, res) => {
  const k = ownKnowledge(req, res);
  const v = k && readKnowledge(req, res);
  if (!v) return;
  q.run('UPDATE ai_knowledge SET title = ?, content = ?, branch_id = ?, updated_by = ?, updated_at = ? WHERE id = ?', v.title, v.content, v.branchId, req.user.id, new Date().toISOString(), k.id);
  res.json({ items: listKnowledge(req.user) });
});

r.delete('/knowledge/:id', managerOnly, (req, res) => {
  const k = ownKnowledge(req, res);
  if (!k) return;
  q.run('DELETE FROM ai_knowledge WHERE id = ?', k.id);
  res.json({ items: listKnowledge(req.user) });
});

// ---- Câu hỏi AI chuyển lên quản lý ----
r.get('/escalations', managerOnly, (req, res) => res.json({ items: escalations(req.user, { all: req.query.all === '1' }) }));

r.post('/escalations/:id/answer', managerOnly, async (req, res) => {
  const c = q.get('SELECT c.*, u.branch_id FROM ai_chats c JOIN users u ON u.id = c.user_id WHERE c.id = ?', Number(req.params.id));
  if (!c || !canAccessBranch(req.user, c.branch_id)) return bad(res, 'Không có câu hỏi này', 404);
  try {
    await answerEscalation(req.user, c.id, req.body?.text, { sendZalo: (thread, group, text) => sendText(thread, group, text) });
  } catch (e) {
    return bad(res, e.message);
  }
  // Lưu luôn vào kiến thức để lần sau AI tự trả lời
  const title = String(req.body?.save_title || '').trim().slice(0, 120);
  if (title) {
    q.run(
      'INSERT INTO ai_knowledge (branch_id, title, content, updated_by, updated_at) VALUES (?, ?, ?, ?, ?)',
      isAdmin(req.user) ? null : req.user.branch_id, title, `Hỏi: ${c.text}\nTrả lời: ${String(req.body.text).trim()}`, req.user.id, new Date().toISOString(),
    );
  }
  res.json({ items: escalations(req.user) });
});

r.put('/settings', (req, res) => {
  if (!isAdmin(req.user)) return bad(res, 'Chỉ quản trị', 403);
  setBotEnabled(!!req.body?.zalo_bot);
  res.json(state(req.user));
});

export default r;
