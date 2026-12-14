// AI giải thích vì sao chốt ca bị lệch và gợi ý chỗ cần kiểm tra.
// Số liệu lệch do luật tính toán (checks.js) quyết định; AI chỉ đọc và giải thích.
import { GoogleGenAI, Type } from '@google/genai';
import { GEMINI_API_KEY, GEMINI_MODEL } from '../../core/config.js';
import { q } from '../../core/db.js';

const client = GEMINI_API_KEY ? new GoogleGenAI({ apiKey: GEMINI_API_KEY }) : null;
export const cashAiEnabled = !!client;

const schema = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING, description: 'Tóm tắt 1-2 câu bằng tiếng Việt cho quản lý' },
    causes: {
      type: Type.ARRAY,
      description: 'Tối đa 3 nguyên nhân có thể / chỗ cần kiểm tra, mỗi ý 1 câu ngắn',
      items: { type: Type.STRING },
    },
  },
  required: ['summary', 'causes'],
};

function buildPrompt(c, issues, avg) {
  const data = {
    tien: c.money,
    ket_phai_co: c.expected_cash,
    lech_ket: c.cash_diff,
    do_kho: c.items.map(({ name, opening, imported, actual, sold }) => ({ mon: name, ton_dau: opening, nhap: imported, thuc_te: actual, da_ban: sold })),
    ghi_chu_thu_ngan: c.note || '',
    trung_binh_7_ca_truoc: avg,
  };
  return [
    'Bạn là kế toán quán đồ uống, kiểm tra phiếu chốt ca của thu ngân.',
    'Công thức: két phải có = tiền đầu ca + tiền mặt bán được + thu khác − chi trong ca − nộp/rút két. Chuyển khoản và app giao hàng KHÔNG vào két.',
    'Đồ khô: đã bán = tồn đầu + nhập − thực tế (âm là thực tế nhiều hơn số có).',
    'Hệ thống đã tìm ra các lỗi sau (đây là sự thật, không tính lại khác đi):',
    JSON.stringify(issues),
    'Số liệu phiếu:',
    JSON.stringify(data),
    'Viết summary ngắn cho quản lý và tối đa 3 causes: nguyên nhân có thể (vd ghi nhầm tiền mặt sang chuyển khoản, quên ghi khoản chi, đếm nhầm mệnh giá, gõ dư số 0, quên ghi hàng nhập).',
    'Chỉ dùng số có trong dữ liệu, không bịa số mới. Nếu không có lỗi thì summary = "Phiếu khớp, không thấy lỗi" và causes rỗng.',
  ].join('\n');
}

export async function explainClosing(c, issues, avg) {
  if (!client) throw new Error('AI chưa bật');
  const res = await client.models.generateContent({
    model: GEMINI_MODEL,
    contents: [{ role: 'user', parts: [{ text: buildPrompt(c, issues, avg) }] }],
    config: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.2 },
  });
  const out = JSON.parse(res.text);
  return { summary: String(out.summary || '').slice(0, 400), causes: (out.causes || []).slice(0, 3).map((x) => String(x).slice(0, 200)) };
}

/** Chạy AI cho 1 phiếu (gọi không chờ sau khi gửi). Lỗi AI không ảnh hưởng phiếu. */
export async function runClosingAi(closingId, c, issues, avg) {
  if (!client) {
    q.run("UPDATE cash_closings SET ai_status = 'skipped' WHERE id = ?", closingId);
    return;
  }
  q.run("UPDATE cash_closings SET ai_status = 'pending' WHERE id = ?", closingId);
  try {
    const note = await explainClosing(c, issues, avg);
    q.run("UPDATE cash_closings SET ai_status = 'done', ai_note = ? WHERE id = ?", JSON.stringify(note), closingId);
  } catch (e) {
    console.error('[AI chốt ca] lỗi', e?.message || e);
    q.run("UPDATE cash_closings SET ai_status = 'error', ai_note = ? WHERE id = ?", JSON.stringify({ summary: 'AI lỗi: ' + String(e?.message || e).slice(0, 200), causes: [] }), closingId);
  }
}
