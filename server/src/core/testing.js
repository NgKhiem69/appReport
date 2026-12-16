// Hỗ trợ test: mỗi file test chạy trên 1 CSDL tạm, có dữ liệu mẫu, server ở cổng ngẫu nhiên.
// Không bao giờ đụng tới server/data thật.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Khởi động server thử. Phải gọi TRƯỚC khi import bất kỳ module nào của app
 * (vì config đọc DATA_DIR lúc import).
 */
export async function startTestServer() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shiftreport-test-'));
  process.env.DATA_DIR = dir;
  process.env.GEMINI_API_KEY = ''; // tắt AI khi test
  process.env.JWT_SECRET = 'test-secret';

  const { q } = await import('./db.js');
  const { seedDemo } = await import('./demo-data.js');
  const { createApp } = await import('./app.js');
  seedDemo();

  const server = createApp().listen(0);
  await new Promise((ok) => server.once('listening', ok));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  /** Gọi API, trả về { status, body } */
  async function api(p, { token, method = 'GET', body, form } = {}) {
    const headers = {};
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    const res = await fetch(base + p, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
    return { status: res.status, body: await res.json().catch(() => null) };
  }

  /** Đăng nhập tài khoản mẫu (mật khẩu = 4 số cuối SĐT) */
  async function login(phone) {
    const r = await api('/auth/login', { method: 'POST', body: { phone, pin: phone.slice(-4) } });
    if (!r.body?.token) throw new Error('Đăng nhập thất bại: ' + phone);
    return r.body.token;
  }

  /** Mở ngay một phiên (đặt giờ mở = vừa qua, hạn = 1 giờ nữa) để test nộp/chốt ca */
  function openSession(sessionId, minutesAgo = 10) {
    const now = Date.now();
    q.run(
      'UPDATE sessions SET opens_at = ?, deadline_at = ?, closes_at = ? WHERE id = ?',
      new Date(now - minutesAgo * 60e3).toISOString(),
      new Date(now + 3600e3).toISOString(),
      new Date(now + 7200e3).toISOString(),
      sessionId,
    );
  }

  async function close() {
    await new Promise((ok) => server.close(ok));
    const { db } = await import('./db.js');
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }

  return { api, login, q, openSession, close, dir, base };
}

/** Ảnh JPEG nhỏ, mỗi lần gọi khác nhau (tránh cờ "ảnh trùng") */
export async function fakeJpeg() {
  const sharp = (await import('sharp')).default;
  const c = () => Math.floor(Math.random() * 255);
  return sharp({ create: { width: 32, height: 32, channels: 3, background: { r: c(), g: c(), b: c() } } }).jpeg().toBuffer();
}
