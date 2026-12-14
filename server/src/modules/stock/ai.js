// AI tóm tắt sai sót của phiếu sổ tồn cho quản lý. Lỗi do luật (checks.js) quyết định; AI chỉ giải thích.
import { GoogleGenAI, Type } from '@google/genai';
import { GEMINI_API_KEY, GEMINI_MODEL } from '../../core/config.js';
import { q } from '../../core/db.js';

const client = GEMINI_API_KEY ? new GoogleGenAI({ apiKey: GEMINI_API_KEY }) : null;

const schema = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING, description: 'Tóm tắt 1-2 câu tiếng Việt cho quản lý' },
    causes: { type: Type.ARRAY, description: 'Tối đa 3 nguyên nhân có thể / việc cần kiểm tra', items: { type: Type.STRING } },
  },
  required: ['summary', 'causes'],
};

async function explain(dto) {
  const lines = dto.lines
    .filter((l) => dto.issues.some((i) => i.item_id === l.item_id || i.items?.includes(l.item_id)))
    .map((l) => ({ mon: l.name, ton_cuoi_hom_truoc: l.prev_closing, ton_dau: l.opening, nhap: l.imported, xuat: l.exported, ton_cuoi: l.closing }));
  const prompt = [
    `Bạn là quản lý kho quán đồ uống, kiểm tra ${dto.book_label} ngày ${dto.date}.`,
    'Công thức: tồn cuối = tồn đầu + nhập − xuất. Tồn đầu hôm nay phải bằng tồn cuối hôm trước.',
    'Hệ thống đã tìm ra các sai sót sau (sự thật, không tính lại khác đi):',
    JSON.stringify(dto.issues.map((i) => i.text)),
    'Số liệu các món liên quan:',
    JSON.stringify(lines),
    'Ghi chú của nhân viên: ' + (dto.note || '(không có)'),
    'Viết summary ngắn và tối đa 3 causes: nguyên nhân có thể (vd chép nhầm dòng, quên ghi nhập/xuất, đếm sai, hao hụt). Chỉ dùng số có trong dữ liệu.',
  ].join('\n');
  const res = await client.models.generateContent({
    model: GEMINI_MODEL,
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    config: { responseMimeType: 'application/json', responseSchema: schema, temperature: 0.2 },
  });
  const out = JSON.parse(res.text);
  return { summary: String(out.summary || '').slice(0, 400), causes: (out.causes || []).slice(0, 3).map((x) => String(x).slice(0, 200)) };
}

/** Chạy sau khi gửi phiếu có sai sót (không chờ). Lỗi AI không ảnh hưởng phiếu. */
export async function runStockAi(sheetId, dto) {
  if (!client || !dto.issues.length) {
    q.run("UPDATE stock_sheets SET ai_status = 'skipped' WHERE id = ?", sheetId);
    return;
  }
  q.run("UPDATE stock_sheets SET ai_status = 'pending' WHERE id = ?", sheetId);
  try {
    q.run("UPDATE stock_sheets SET ai_status = 'done', ai_note = ? WHERE id = ?", JSON.stringify(await explain(dto)), sheetId);
  } catch (e) {
    console.error('[AI sổ tồn] lỗi', e?.message || e);
    q.run("UPDATE stock_sheets SET ai_status = 'error', ai_note = ? WHERE id = ?", JSON.stringify({ summary: 'AI lỗi: ' + String(e?.message || e).slice(0, 200), causes: [] }), sheetId);
  }
}
