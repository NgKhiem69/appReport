// Tạo ứng dụng Express (không mở cổng, không chạy lịch) – dùng cho index.js và cho test
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { UPLOAD_DIR, WEB_DIST } from './config.js';
import './db.js';
import { aiEnabled } from '../modules/reports/ai.js';
import authRoutes from '../modules/auth/routes.js';
import sessionRoutes from '../modules/reports/routes.js';
import reviewRoutes from '../modules/reports/reviews.routes.js';
import manageRoutes from '../modules/manage/routes.js';
import zaloRoutes from '../modules/zalo/routes.js';
import cashRoutes from '../modules/cash/routes.js';
import stockRoutes from '../modules/stock/routes.js';
import notificationRoutes from '../modules/notifications/routes.js';
import assistantRoutes from '../modules/assistant/routes.js';
import todoRoutes from '../modules/todo/routes.js';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true, ai: aiEnabled }));
  app.use('/api/auth', authRoutes);
  app.use('/api/sessions', sessionRoutes);
  app.use('/api/reviews', reviewRoutes);
  app.use('/api/zalo', zaloRoutes);
  app.use('/api/cash', cashRoutes);
  app.use('/api/stock', stockRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/assistant', assistantRoutes);
  app.use('/api/todo', todoRoutes);
  app.use('/api', manageRoutes);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Không có API này' }));

  app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '1d', fallthrough: false }));

  // Khi đã build giao diện (web/dist) thì server phục vụ luôn
  if (fs.existsSync(WEB_DIST)) {
    app.use(express.static(WEB_DIST));
    app.get(/^(?!\/api|\/uploads).*/, (req, res) => res.sendFile(path.join(WEB_DIST, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err?.status === 404 || err?.statusCode === 404) return res.status(404).end();
    const msg = err?.code === 'LIMIT_FILE_SIZE' ? 'Ảnh quá lớn (tối đa 20MB)' : err?.message || 'Lỗi máy chủ';
    if (!err?.code?.startsWith?.('LIMIT_')) console.error(err);
    res.status(err?.code?.startsWith?.('LIMIT_') ? 400 : 500).json({ error: msg });
  });
  return app;
}
