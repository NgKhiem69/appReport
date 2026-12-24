// Lưu ảnh tải lên: nén JPEG bằng sharp, tính mã băm (phát hiện ảnh trùng), đường dẫn /uploads, xóa file
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import multer from 'multer';
import { UPLOAD_DIR } from './config.js';

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/^image\//.test(file.mimetype)) cb(null, true);
    else cb(new Error('Chỉ nhận file ảnh'));
  },
});

export const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/** Nén ảnh thành JPEG (cạnh dài tối đa 1600px, vẫn đọc được dấu Timemark), trả về đường dẫn tương đối */
export async function saveJpeg(buffer, subdir, size = 1600) {
  const dir = path.join(UPLOAD_DIR, subdir);
  fs.mkdirSync(dir, { recursive: true });
  const name = crypto.randomBytes(12).toString('hex') + '.jpg';
  await sharp(buffer)
    .rotate()
    .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' }) // ảnh nền trong suốt: JPEG không có trong suốt nên lót nền trắng
    .jpeg({ quality: 82 })
    .toFile(path.join(dir, name));
  return path.posix.join(subdir.replace(/\\/g, '/'), name);
}

export const absPath = (rel) => path.join(UPLOAD_DIR, rel);
export const fileUrl = (rel) => (rel ? '/uploads/' + rel : null);

export function removeFile(rel) {
  if (!rel) return;
  try {
    fs.unlinkSync(absPath(rel));
  } catch {
    /* đã xóa */
  }
}
