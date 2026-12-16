// Checklist của khung: danh sách việc nhân viên tích khi nộp báo cáo (vd nhà vệ sinh).
// Dùng chung cho cả nhóm khung (vd 8 khung đầu/cuối ca) giống hạng mục ảnh. Mục chưa tích sẽ báo quản lý.
import { q, tx } from '../../core/db.js';

export const CHECKLIST_TEMPLATES = {
  ve_sinh: {
    label: 'Nhà vệ sinh',
    items: [
      'Bồn cầu sạch, không ố vàng, không cặn',
      'Bồn tiểu sạch, không cặn, đã xả nước',
      'Lavabo, vòi nước sạch, không đọng nước',
      'Gương sạch, không vết nước',
      'Sàn khô, không rác, không nước đọng',
      'Tường, vách ngăn, cửa sạch',
      'Thùng rác đã đổ, thay túi mới',
      'Giấy vệ sinh đủ dùng 2-3 giờ',
      'Nước rửa tay còn trên 10%',
      'Giấy lau tay / khăn đủ dùng',
      'Không có mùi hôi, đã xịt thơm',
      'Dụng cụ vệ sinh để đúng chỗ, gọn gàng',
      'Đèn, quạt hút hoạt động bình thường',
    ],
  },
  pha_che: {
    label: 'Pha chế',
    items: [
      'Mặt quầy bar sạch, khô, không đồ thừa',
      'Máy pha cà phê, vòi hơi đã vệ sinh',
      'Máy xay, ca đong, dụng cụ đã rửa sạch',
      'Bồn rửa sạch, không đọng nước, không rác',
      'Tủ mát, tủ đông sạch, đúng nhiệt độ',
      'Nguyên liệu đậy kín, dán nhãn ngày mở',
      'Không có nguyên liệu hết hạn',
      'Đá viên đủ dùng, thùng đá sạch',
      'Ly, ống hút, nắp đủ dùng cho ca',
      'Thùng rác đã đổ, thay túi mới',
      'Khăn lau đã giặt, để đúng chỗ',
      'Sàn khu bar khô, sạch',
    ],
  },
  phuc_vu: {
    label: 'Phục vụ',
    items: [
      'Bàn ghế sạch, xếp ngay ngắn',
      'Sàn sạch, khô, không rác',
      'Menu sạch, đủ số lượng',
      'Khăn giấy, ống hút, muỗng trên bàn đủ',
      'Kệ / quầy nước lọc, đá sạch và đủ',
      'Thùng rác khu khách đã đổ',
      'Cửa kính, cửa ra vào sạch',
      'Cây, đồ trang trí gọn gàng',
      'Đèn, quạt, máy lạnh hoạt động bình thường',
      'Nhạc bật đúng âm lượng',
      'Khu để xe gọn gàng',
    ],
  },
};

/** Khóa của checklist: theo nhóm khung (dùng chung 8 khung), khung lẻ thì theo id khung */
export const checklistKey = (slot) => slot.item_group || 'slot:' + slot.id;

export const getChecklist = (slot) =>
  q.all('SELECT id, text FROM slot_checklist WHERE list_key = ? ORDER BY position, id', checklistKey(slot));

/** Thay cả danh sách. Mục giữ nguyên chữ thì giữ id (để phiên đang làm dở không mất dấu tích). */
export function setChecklist(slot, texts) {
  const key = checklistKey(slot);
  const clean = [...new Set((texts || []).map((t) => String(t || '').trim().slice(0, 160)).filter(Boolean))].slice(0, 60);
  tx(() => {
    const old = Object.fromEntries(q.all('SELECT id, text FROM slot_checklist WHERE list_key = ?', key).map((r) => [r.text, r.id]));
    const keep = new Set();
    clean.forEach((text, i) => {
      if (old[text]) {
        q.run('UPDATE slot_checklist SET position = ? WHERE id = ?', i + 1, old[text]);
        keep.add(old[text]);
      } else {
        q.run('INSERT INTO slot_checklist (list_key, position, text) VALUES (?, ?, ?)', key, i + 1, text);
      }
    });
    for (const id of Object.values(old)) if (!keep.has(id)) q.run('DELETE FROM slot_checklist WHERE id = ?', id);
  });
  return getChecklist(slot);
}

/** Kết quả tích của 1 lần nộp: [{ id, text, done }] (nháp → theo danh sách hiện tại; đã nộp → giữ như lúc nộp) */
export function checklistResult(slot, sub) {
  const saved = sub?.checks_json ? JSON.parse(sub.checks_json) : null;
  if (saved && sub.status !== 'draft' && sub.status !== 'rejected') return saved;
  const done = new Set((saved || []).filter((c) => c.done).map((c) => c.id));
  return getChecklist(slot).map((c) => ({ id: c.id, text: c.text, done: done.has(c.id) }));
}

/** "Checklist thiếu 2/13 · Sự cố: vòi rò nước" – để ghi vào thông báo cho quản lý */
export function checklistSummary(sub) {
  const parts = [];
  const list = sub?.checks_json ? JSON.parse(sub.checks_json) : [];
  const miss = list.filter((c) => !c.done);
  if (list.length) parts.push(miss.length ? `Checklist thiếu ${miss.length}/${list.length}` : 'Checklist đủ');
  if (sub?.incident) parts.push('Sự cố: ' + sub.incident.slice(0, 80));
  return parts.join(' · ');
}
