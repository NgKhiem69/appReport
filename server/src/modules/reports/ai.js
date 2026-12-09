import fs from 'node:fs';
import { GoogleGenAI, Type } from '@google/genai';
import { GEMINI_API_KEY, GEMINI_MODEL } from '../../core/config.js';

const client = GEMINI_API_KEY ? new GoogleGenAI({ apiKey: GEMINI_API_KEY }) : null;
export const aiEnabled = !!client;

const schema = {
  type: Type.OBJECT,
  properties: {
    same_place: { type: Type.BOOLEAN, description: 'Ảnh nộp chụp đúng khu vực/đồ vật như ảnh mẫu' },
    score: { type: Type.INTEGER, description: '0-100, mức đạt chuẩn so với ảnh mẫu và tiêu chí' },
    verdict: { type: Type.STRING, enum: ['dat', 'xem_lai'] },
    reason: { type: Type.STRING, description: 'Nhận xét ngắn bằng tiếng Việt, tối đa 2 câu' },
    stamp: {
      type: Type.OBJECT,
      description: 'Thông tin in trên ảnh nộp bởi app chấm công ảnh (vd Timemark)',
      properties: {
        has_stamp: { type: Type.BOOLEAN },
        time: { type: Type.STRING, description: 'HH:mm, rỗng nếu không thấy' },
        date: { type: Type.STRING, description: 'dd/mm/yyyy, rỗng nếu không thấy' },
        name: { type: Type.STRING },
        company: { type: Type.STRING },
        address: { type: Type.STRING },
        code: { type: Type.STRING, description: 'Mã ảnh, vd WPDN2KNNA9MT2D' },
      },
      required: ['has_stamp'],
    },
  },
  required: ['same_place', 'score', 'verdict', 'reason', 'stamp'],
};

function buildPrompt({ title, criteria, hasSample }) {
  return [
    'Bạn là quản lý kiểm tra vệ sinh và chuẩn bị đầu/cuối ca ở quán đồ uống.',
    `Hạng mục: "${title}".`,
    criteria ? `Tiêu chí của quản lý: ${criteria}` : '',
    hasSample
      ? 'Ảnh thứ nhất là ẢNH MẪU chuẩn, ảnh thứ hai là ẢNH NHÂN VIÊN NỘP. So sánh: có chụp đúng khu vực/đồ vật không, mức sạch sẽ, gọn gàng, sắp xếp có giống chuẩn không.'
      : 'Chưa có ảnh mẫu. Chỉ đánh giá ảnh nhân viên nộp theo tên hạng mục và tiêu chí; same_place = true nếu ảnh đúng đồ vật/khu vực của hạng mục.',
    'Chấm score 0-100. verdict = "dat" khi score >= 70 và đúng khu vực, ngược lại "xem_lai".',
    'Bỏ qua phần chữ/logo in đè khi chấm vệ sinh.',
    'Đọc thêm dấu thông tin in trên ảnh nộp (giờ, ngày, họ tên, công ty, địa chỉ, mã ảnh). Không đoán, không thấy thì để rỗng.',
  ]
    .filter(Boolean)
    .join('\n');
}

const img = (p) => ({ inlineData: { mimeType: 'image/jpeg', data: fs.readFileSync(p).toString('base64') } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function comparePhotos({ samplePath, photoPath, title, criteria }) {
  if (!client) throw new Error('AI chưa bật');
  const parts = [{ text: buildPrompt({ title, criteria, hasSample: !!samplePath }) }];
  if (samplePath) parts.push({ text: 'ẢNH MẪU:' }, img(samplePath));
  parts.push({ text: 'ẢNH NHÂN VIÊN NỘP:' }, img(photoPath));

  for (let attempt = 0; ; attempt++) {
    try {
      const res = await client.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: 'user', parts }],
        config: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.2 },
      });
      const out = JSON.parse(res.text);
      out.score = Math.max(0, Math.min(100, Math.round(Number(out.score) || 0)));
      return out;
    } catch (e) {
      const status = e?.status || e?.code;
      if (attempt < 2 && (status === 429 || status === 503 || status === 500)) {
        await sleep(15000 * (attempt + 1));
        continue;
      }
      throw e;
    }
  }
}
