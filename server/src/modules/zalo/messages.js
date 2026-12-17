// Soạn nội dung tin Zalo (mời nộp báo cáo, kết quả) và mã QR dẫn tới trang nộp
import QRCode from 'qrcode';
import sharp from 'sharp';
import { TZ } from '../../core/time.js';

const hhmm = (iso) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
const dmy = (ymd) => ymd.split('-').reverse().join('/');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

/** Ảnh thẻ: tiêu đề + chi nhánh + mã QR dẫn tới form báo cáo */
export async function qrCard(session, link) {
  const W = 560;
  const qrSize = 420;
  const qr = await QRCode.toBuffer(link, { width: qrSize, margin: 1, errorCorrectionLevel: 'M' });
  const title = `${session.slot_name} ${hhmm(session.opens_at)}`;
  const head = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="110">
      <style>text{font-family:'Segoe UI',Arial,'Noto Sans',sans-serif;text-anchor:middle}</style>
      <text x="${W / 2}" y="48" font-size="${title.length > 30 ? 26 : 32}" font-weight="700" fill="#1b1b1b">${esc(title)}</text>
      <text x="${W / 2}" y="90" font-size="24" fill="#555">${esc(session.branch_name)} · ${dmy(session.date)}</text>
    </svg>`,
  );
  const png = await sharp({ create: { width: W, height: 110 + qrSize + 30, channels: 3, background: '#ffffff' } })
    .composite([
      { input: head, top: 0, left: 0 },
      { input: qr, top: 110, left: (W - qrSize) / 2 },
    ])
    .png()
    .toBuffer();
  const meta = await sharp(png).metadata();
  return { data: png, filename: `bao-cao-${session.code}.png`, metadata: { totalSize: png.length, width: meta.width, height: meta.height } };
}

export function openText(s, items, link) {
  const names = items.map((i) => i.title.toLowerCase()).join(', ');
  return [
    `⏰ Đến giờ báo cáo ${s.slot_name.toLowerCase()} - ${s.branch_name}`,
    `Vui lòng gửi ${items.length} ảnh: ${names}`,
    `Hạn: ${hhmm(s.deadline_at)} (nhận trễ đến ${hhmm(s.closes_at)})`,
    `📲 Gửi báo cáo bằng form: ${link}`,
  ].join('\n');
}

export function remindText(s, link) {
  return [
    `⚠️ ${s.slot_name} - ${s.branch_name}: chưa có báo cáo, đã quá hạn ${hhmm(s.deadline_at)}.`,
    `Còn nhận trễ đến ${hhmm(s.closes_at)}. Gửi ngay tại: ${link}`,
  ].join('\n');
}

export function missedText(s) {
  return `⛔ ${s.slot_name} (${dmy(s.date)}) - ${s.branch_name}: đã hết giờ nhận lúc ${hhmm(s.closes_at)}, KHÔNG có báo cáo.`;
}

export function resultText(s, sub, link, stillOpen) {
  if (sub.status === 'approved') {
    return `✅ ${s.slot_name} (${dmy(s.date)}) - ${sub.submitter_name}: ĐẠT.${sub.review_note ? ' Ghi chú: ' + sub.review_note : ''}`;
  }
  const lines = [`❌ ${s.slot_name} (${dmy(s.date)}) - ${sub.submitter_name}: KHÔNG ĐẠT.`, `Lý do: ${sub.review_note}`];
  if (stillOpen) lines.push(`Vui lòng chụp lại và gửi lại trước ${hhmm(s.closes_at)}: ${link}`);
  return lines.join('\n');
}

export function testText(branchName) {
  return `🔔 Tin thử từ hệ thống báo cáo ca – chi nhánh ${branchName}. Nhóm này sẽ nhận thông báo báo cáo đầu/cuối ca.`;
}
