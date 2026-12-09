// Điểm chạy server: tạo app, mở cổng, bật lịch gửi Zalo / dọn ảnh
import { PORT, GEMINI_MODEL } from './core/config.js';
import { createApp } from './core/app.js';
import { aiEnabled } from './modules/reports/ai.js';
import { startScheduler } from './core/scheduler.js';

createApp().listen(PORT, () => {
  console.log(`API chạy tại http://localhost:${PORT}`);
  console.log(aiEnabled ? `AI so ảnh: BẬT (${GEMINI_MODEL})` : 'AI so ảnh: TẮT (chưa có GEMINI_API_KEY trong server/.env)');
  startScheduler();
});
