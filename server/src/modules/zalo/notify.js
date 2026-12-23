// Gửi tin vào nhóm Zalo của chi nhánh: mời nộp khi khung mở, kết quả duyệt, cảnh báo thu ngân / sổ tồn
import { q } from '../../core/db.js';
import { vnDateStr, vnAt } from '../../core/time.js';
import { sessionLink, sessionState } from '../reports/sessions.js';
import { isConnected, sendToGroup } from './client.js';
import { qrCard, openText, remindText, missedText, resultText, testText } from './messages.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();

function log(kind, { branchId, sessionId, groupId, ok, error, preview }) {
  q.run(
    'INSERT INTO zalo_logs (branch_id, session_id, kind, group_id, ok, error, preview, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    branchId ?? null, sessionId ?? null, kind, groupId ?? null, ok ? 1 : 0, error ? String(error).slice(0, 300) : null,
    preview ? String(preview).slice(0, 500) : null, nowIso(),
  );
}

async function send(kind, branch, text, image, sessionId) {
  try {
    await sendToGroup(branch.zalo_group_id, text, image);
    log(kind, { branchId: branch.id, sessionId, groupId: branch.zalo_group_id, ok: true, preview: text });
    return true;
  } catch (e) {
    console.error(`[zalo] gửi ${kind} lỗi:`, e?.message || e);
    log(kind, { branchId: branch.id, sessionId, groupId: branch.zalo_group_id, ok: false, error: e?.message || e, preview: text });
    return false;
  }
}

const loadSession = (where, ...p) =>
  q.get(`SELECT s.*, b.name AS branch_name FROM sessions s JOIN branches b ON b.id = s.branch_id WHERE ${where}`, ...p);
const itemsOf = (s) => q.all('SELECT title FROM slot_items WHERE slot_id = ? ORDER BY position, id', s.slot_id);
const branchOf = (id) => q.get('SELECT * FROM branches WHERE id = ?', id);

/** Nội dung tin mở khung (dùng cho xem trước và gửi) */
export async function buildOpenMessage(s) {
  const link = sessionLink(s.code);
  return { text: openText(s, itemsOf(s), link), image: await qrCard(s, link) };
}

export async function sendOpen(s, kind = 'open') {
  const b = branchOf(s.branch_id);
  if (!b?.zalo_group_id) throw new Error('Chi nhánh chưa chọn nhóm Zalo');
  if (!isConnected()) throw new Error('Zalo chưa kết nối');
  const m = await buildOpenMessage(s);
  const ok = await send(kind, b, m.text, m.image, s.id);
  if (ok) q.run('UPDATE sessions SET notified_at = ? WHERE id = ?', nowIso(), s.id);
  return ok;
}

export async function sendTest(branchId) {
  const b = branchOf(branchId);
  if (!b?.zalo_group_id) throw new Error('Chi nhánh chưa chọn nhóm Zalo');
  if (!isConnected()) throw new Error('Zalo chưa kết nối');
  return send('test', b, testText(b.name), null, null);
}

/** Báo kết quả duyệt vào nhóm (gọi sau khi quản lý duyệt) */
export async function notifyResult(submissionId) {
  const sub = q.get(
    'SELECT sub.*, u.name AS submitter_name FROM submissions sub LEFT JOIN users u ON u.id = sub.user_id WHERE sub.id = ?',
    submissionId,
  );
  if (!sub) return;
  const s = loadSession('s.id = ?', sub.session_id);
  const b = branchOf(s.branch_id);
  if (!b?.zalo_group_id || !b.zalo_notify_result || !isConnected()) return;
  const open = ['dang_mo', 'tre'].includes(sessionState(s));
  await send('result', b, resultText(s, sub, sessionLink(s.code), open), null, s.id);
}

/** Báo chốt ca thu ngân (lệch / yêu cầu sửa) vào nhóm Zalo nếu chi nhánh bật */
export async function notifyCash(branchId, kind, text) {
  const b = branchOf(branchId);
  if (!b?.zalo_group_id || !b.zalo_notify_cash || !isConnected()) return false;
  return send(kind, b, text, null, null);
}

/** Báo sổ tồn (mời nhập / có sai sót) vào nhóm Zalo nếu chi nhánh bật */
export async function notifyStock(branchId, kind, text) {
  const b = branchOf(branchId);
  if (!b?.zalo_group_id || !b.zalo_notify_stock || !isConnected()) return false;
  return send(kind, b, text, null, null);
}

// ---- Chạy mỗi phút: tin mở khung, nhắc trễ, báo bỏ lỡ ----
let busy = false;

export async function zaloTick() {
  if (busy || !isConnected()) return;
  busy = true;
  try {
    const today = vnDateStr();
    const yesterday = vnDateStr(new Date(vnAt(today, '12:00').getTime() - 86400000));
    const now = new Date();
    const rows = q.all(
      `SELECT s.*, b.name AS branch_name, b.zalo_group_id, b.zalo_notify_open, b.zalo_notify_remind,
         sub.status AS sub_status
       FROM sessions s
       JOIN branches b ON b.id = s.branch_id
       LEFT JOIN submissions sub ON sub.session_id = s.id
       WHERE s.date IN (?, ?) AND b.zalo_group_id IS NOT NULL AND b.zalo_group_id != ''
       ORDER BY s.opens_at, s.id`,
      today, yesterday,
    );
    for (const s of rows) {
      if (!isConnected()) break;
      const opens = new Date(s.opens_at);
      const deadline = new Date(s.deadline_at);
      const closes = new Date(s.closes_at);
      const noReport = !s.sub_status || s.sub_status === 'draft';
      const b = { id: s.branch_id, zalo_group_id: s.zalo_group_id };

      // 1. Đến giờ mở khung (bỏ qua nếu server tắt tới quá hạn – phần nhắc trễ sẽ lo)
      if (!s.notified_at && s.zalo_notify_open && now >= opens && now <= deadline) {
        q.run('UPDATE sessions SET notified_at = ? WHERE id = ?', nowIso(), s.id);
        const m = await buildOpenMessage(s);
        await send('open', b, m.text, m.image, s.id);
        await sleep(1500);
      }
      // 2. Quá hạn mà chưa có báo cáo
      if (!s.reminded_at && s.zalo_notify_remind && noReport && now > deadline && now <= closes) {
        q.run('UPDATE sessions SET reminded_at = ? WHERE id = ?', nowIso(), s.id);
        await send('remind', b, remindText(s, sessionLink(s.code)), null, s.id);
        await sleep(1500);
      }
      // 3. Hết giờ nhận mà vẫn không có báo cáo (chỉ báo trong 2 giờ sau khi đóng)
      if (!s.missed_notified_at && !s.quiet && s.zalo_notify_remind && noReport && now > closes && now - closes < 2 * 3600000) {
        q.run('UPDATE sessions SET missed_notified_at = ? WHERE id = ?', nowIso(), s.id);
        await send('missed', b, missedText(s), null, s.id);
        await sleep(1500);
      }
    }
  } catch (e) {
    console.error('[zalo] tick lỗi:', e?.message || e);
  } finally {
    busy = false;
  }
}
