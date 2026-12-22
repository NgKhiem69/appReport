// Việc chạy tự động (node-cron): mỗi phút tạo phiên + gửi Zalo + thông báo; 6h30 tổng hợp Excel tháng; mỗi giờ dọn ảnh cũ
import cron from 'node-cron';
import { q } from './db.js';
import { TZ, vnDateStr } from './time.js';
import { ensureSessionsForDate, syncSlotSessions } from '../modules/reports/sessions.js';
import { migrateGroupSlots } from '../modules/manage/shifts.js';
import { migrateStockCatalog } from '../modules/stock/items.js';
import { removeFile } from './images.js';
import { PHOTO_RETENTION_HOURS } from './config.js';
import { resumePendingAi } from '../modules/reports/checks.js';
import { zaloTick } from '../modules/zalo/notify.js';
import { loginSaved } from '../modules/zalo/client.js';
import { notificationTick } from '../modules/notifications/events.js';
import { monthlyExportTick } from '../modules/stock/exports.js';
import { monthlyCashExportTick } from '../modules/cash/exports.js';
import { initZaloBot } from '../modules/assistant/zalo-bot.js';

/** Xóa file ảnh nhân viên nộp quá hạn lưu; giữ lại điểm, nhận xét, kết quả duyệt */
export function cleanupOldPhotos() {
  const cutoff = new Date(Date.now() - PHOTO_RETENTION_HOURS * 3600000).toISOString();
  const rows = q.all('SELECT id, path FROM submission_photos WHERE deleted_at IS NULL AND path IS NOT NULL AND uploaded_at < ?', cutoff);
  const now = new Date().toISOString();
  for (const r of rows) {
    removeFile(r.path);
    q.run('UPDATE submission_photos SET path = NULL, deleted_at = ? WHERE id = ?', now, r.id);
  }
  if (rows.length) console.log(`[dọn ảnh] đã xóa ${rows.length} ảnh cũ hơn ${PHOTO_RETENTION_HOURS} giờ`);
}

export function startScheduler() {
  // Khung cũ: chuyển sang giờ mới (đầu ca từ giờ vào ca 15 phút, cuối ca 15 phút trước giờ ra ca)
  const redone = migrateStockCatalog();
  if (redone.length) console.log('Sổ tồn: nạp danh mục món mới theo sổ giấy:', redone.join(', '));
  for (const id of migrateGroupSlots()) syncSlotSessions(q.get('SELECT * FROM slots WHERE id = ?', id), vnDateStr());
  ensureSessionsForDate(vnDateStr());
  cleanupOldPhotos();
  resumePendingAi();
  initZaloBot(); // trợ lý AI trên Zalo (nếu quản trị đã bật)
  loginSaved().then(() => zaloTick());

  // Mỗi phút: đảm bảo có phiên của hôm nay, rồi gửi tin Zalo đến hạn
  cron.schedule(
    '* * * * *',
    () => {
      ensureSessionsForDate(vnDateStr());
      zaloTick();
      notificationTick().catch((e) => console.error('[thông báo] lỗi', e?.message || e));
    },
    { timezone: TZ },
  );
  // Sổ tồn: tháng trước chưa có file Excel thì tổng hợp rồi dọn dữ liệu tháng đó
  const exportTick = () => monthlyExportTick().then((r) => r.length && console.log('[sổ tồn] đã tổng hợp Excel:', r.map((x) => x.file).join(', '))).catch((e) => console.error('[sổ tồn] lỗi tổng hợp Excel', e?.message || e));
  // Chốt ca thu ngân: tháng trước chưa có file Excel thì tổng hợp (không xóa phiếu)
  const cashExportTick = () => monthlyCashExportTick().then((r) => r.length && console.log('[chốt ca] đã tổng hợp Excel:', r.map((x) => x.file).join(', '))).catch((e) => console.error('[chốt ca] lỗi tổng hợp Excel', e?.message || e));
  exportTick();
  cashExportTick();
  cron.schedule('30 6 * * *', () => { exportTick(); cashExportTick(); }, { timezone: TZ });
  // Mỗi giờ (phút 5): xóa ảnh nộp quá hạn lưu
  cron.schedule('5 * * * *', cleanupOldPhotos, { timezone: TZ });
}
