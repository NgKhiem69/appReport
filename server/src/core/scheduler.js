import cron from 'node-cron';
import { q } from './db.js';
import { TZ, vnDateStr } from './time.js';
import { ensureSessionsForDate, syncSlotSessions } from '../modules/reports/sessions.js';
import { migrateShiftSlots } from '../modules/manage/shifts.js';
import { removeFile } from './images.js';
import { PHOTO_RETENTION_DAYS } from './config.js';
import { resumePendingAi } from '../modules/reports/checks.js';
import { zaloTick } from '../modules/zalo/notify.js';
import { loginSaved } from '../modules/zalo/client.js';

/** Xóa file ảnh nhân viên nộp quá hạn lưu; giữ lại điểm, nhận xét, kết quả duyệt */
export function cleanupOldPhotos() {
  const cutoff = new Date(Date.now() - PHOTO_RETENTION_DAYS * 86400000).toISOString();
  const rows = q.all('SELECT id, path FROM submission_photos WHERE deleted_at IS NULL AND path IS NOT NULL AND uploaded_at < ?', cutoff);
  const now = new Date().toISOString();
  for (const r of rows) {
    removeFile(r.path);
    q.run('UPDATE submission_photos SET path = NULL, deleted_at = ? WHERE id = ?', now, r.id);
  }
  if (rows.length) console.log(`[dọn ảnh] đã xóa ${rows.length} ảnh cũ hơn ${PHOTO_RETENTION_DAYS} ngày`);
}

export function startScheduler() {
  // Dữ liệu cũ: đổi giờ khung đầu ca sang mở đúng giờ vào ca, cập nhật phiên từ hôm nay
  const today = vnDateStr();
  for (const id of migrateShiftSlots()) syncSlotSessions(q.get('SELECT * FROM slots WHERE id = ?', id), today);
  ensureSessionsForDate(today);
  cleanupOldPhotos();
  resumePendingAi();
  loginSaved().then(() => zaloTick());

  // Mỗi phút: đảm bảo có phiên của hôm nay, rồi gửi tin Zalo đến hạn
  cron.schedule(
    '* * * * *',
    () => {
      ensureSessionsForDate(vnDateStr());
      zaloTick();
    },
    { timezone: TZ },
  );
  // Mỗi giờ (phút 5): xóa ảnh nộp quá hạn lưu
  cron.schedule('5 * * * *', cleanupOldPhotos, { timezone: TZ });
}
