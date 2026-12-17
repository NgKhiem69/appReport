// Cấu hình đọc từ .env: thư mục dữ liệu, cổng, khóa Gemini, số giờ giữ ảnh, khóa ký JWT
import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// core/ → src/ → server/
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const WEB_DIST = path.resolve(ROOT, '..', 'web', 'dist');

export const PORT = Number(process.env.PORT) || 4000;
export const PUBLIC_URL = (process.env.PUBLIC_URL || 'http://localhost:5173').replace(/\/$/, '');
export const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
// Số giờ giữ ảnh nhân viên nộp (mặc định 48 giờ). PHOTO_RETENTION_DAYS cũ vẫn đọc được.
export const PHOTO_RETENTION_HOURS =
  Number(process.env.PHOTO_RETENTION_HOURS) || (Number(process.env.PHOTO_RETENTION_DAYS) ? Number(process.env.PHOTO_RETENTION_DAYS) * 24 : 48);
// AI: mức giống ảnh mẫu tối thiểu để đạt (%)
export const AI_PASS_SCORE = Number(process.env.AI_PASS_SCORE) || 40;

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function loadSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const file = path.join(DATA_DIR, 'jwt-secret');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'));
  return fs.readFileSync(file, 'utf8').trim();
}
export const JWT_SECRET = loadSecret();
