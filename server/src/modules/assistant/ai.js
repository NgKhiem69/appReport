// Gọi Gemini trả lời câu hỏi của nhân viên / quản lý. Chỉ trả lời dựa trên hướng dẫn app, kiến thức quản lý soạn
// và dữ liệu thật của người hỏi; không biết thì chuyển quản lý (escalate).
import { GoogleGenAI, Type } from '@google/genai';
import { GEMINI_API_KEY, GEMINI_MODEL } from '../../core/config.js';
import { APP_GUIDE } from './guide.js';

const client = GEMINI_API_KEY ? new GoogleGenAI({ apiKey: GEMINI_API_KEY }) : null;
export const assistantAiEnabled = !!client;

const schema = {
  type: Type.OBJECT,
  properties: {
    answer: { type: Type.STRING, description: 'Câu trả lời tiếng Việt, văn bản thường' },
    escalate: { type: Type.BOOLEAN, description: 'true nếu không đủ thông tin hoặc cần quản lý quyết định' },
  },
  required: ['answer', 'escalate'],
};

export function systemPrompt({ context, knowledge }) {
  return [
    'Bạn là trợ lý của quán, giải đáp thắc mắc cho nhân viên và quản lý về công việc và cách dùng app "Hệ thống quản trị".',
    'QUY TẮC:',
    '- Trả lời tiếng Việt, ngắn gọn (tối đa khoảng 6 câu), thân thiện, xưng "mình", gọi người hỏi là "bạn". Viết văn bản thường, không dùng ** hay #; cần liệt kê thì dùng dòng bắt đầu bằng "- ".',
    '- CHỈ dùng thông tin trong HƯỚNG DẪN APP, KIẾN THỨC CỦA QUÁN và DỮ LIỆU HIỆN TẠI bên dưới. Không bịa số liệu, giờ giấc, quy định. Kiến thức của quán ưu tiên hơn hướng dẫn chung.',
    '- Dữ liệu đã được lọc theo quyền người hỏi: không suy đoán hay tiết lộ việc của người khác ngoài những gì có trong dữ liệu.',
    '- Bạn không tự thao tác được trên app (không nộp, sửa, duyệt thay ai) – chỉ hướng dẫn cách làm.',
    '- Hỏi về QUY ĐỊNH chung (cách xin nghỉ, đổi ca, mức phạt, lương học việc, tạm ứng, quy trình làm việc…) thì trả lời theo KIẾN THỨC CỦA QUÁN, escalate = false.',
    '- Nếu không có thông tin để trả lời, hoặc cần quản lý quyết định cho trường hợp cụ thể của người hỏi (duyệt nghỉ, duyệt đổi ca, lương thưởng của riêng mình, sự cố, khiếu nại…): đặt escalate = true và nói rằng câu hỏi đã được chuyển cho quản lý.',
    '- Câu hỏi không liên quan công việc ở quán: từ chối nhẹ nhàng trong 1 câu, escalate = false.',
    '',
    '=== HƯỚNG DẪN APP ===',
    APP_GUIDE,
    '',
    '=== KIẾN THỨC CỦA QUÁN (quản lý soạn) ===',
    knowledge || '(chưa có)',
    '',
    '=== DỮ LIỆU HIỆN TẠI ===',
    context,
  ].join('\n');
}

let override = null;
/** Chỉ dùng cho kiểm thử: thay Gemini bằng hàm giả (prompt, history, question) => { answer, escalate } */
export function __setAnswererForTest(fn) {
  override = fn;
}

/** history: [{ role: 'user'|'assistant'|'manager', text }] (cũ → mới) */
export async function generateAnswer({ system, history, question }) {
  if (override) return override(system, history, question);
  if (!client) return null;
  const contents = [
    ...history.map((h) => ({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.role === 'manager' ? `(Quản lý trả lời) ${h.text}` : h.text }] })),
    { role: 'user', parts: [{ text: question }] },
  ];
  const res = await client.models.generateContent({
    model: GEMINI_MODEL,
    contents,
    config: { systemInstruction: system, responseMimeType: 'application/json', responseSchema: schema, temperature: 0.3, maxOutputTokens: 800 },
  });
  const out = JSON.parse(res.text);
  return { answer: String(out.answer || '').trim().slice(0, 2000), escalate: !!out.escalate };
}
