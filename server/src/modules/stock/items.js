// Danh mục món của sổ tồn bar (nguyên liệu pha chế) và sổ tồn quầy (vật tư), chép từ sổ giấy của quán.
// Quản lý sửa được trên web (thêm, đổi tên, sắp xếp, tắt).
import { q } from '../../core/db.js';

export const BOOKS = {
  bar: { label: 'Sổ tồn bar', role: 'barista' },
  quay: { label: 'Sổ tồn quầy', role: 'cashier' },
};

// [nhóm, [[tên, hãng], ...]]
const BAR = [
  ['Đường', [['Đường trắng'], ['Đường nước', 'Gloofood']]],
  ['Sữa hạt', [['Sữa tươi', 'Mlekovita'], ['Sữa yến mạch Oatside', 'Oatside'], ['Sữa chua Star có đường', 'Vinamilk'], ['Sữa đặc Phương Nam xanh lá', 'NSPN']]],
  ['Kem béo', [['Kem béo lùn', 'Rich'], ['Kem béo cao (topping cream)', 'Rich'], ['Cốt dừa']]],
  ['Mứt', [['Mứt dâu tằm', 'Boduo'], ['Mứt nhãn', 'MaoMao'], ['Mứt dứa', 'Boduo'], ['Mứt ổi', 'Boduo'], ['Mứt đào nhài', 'Boduo']]],
  ['Syrup', [['Dâu tằm ngâm'], ['Siro lựu cô đặc 65%', 'Daka'], ['Siro lựu', 'Dedu'], ['Siro đào Mornin', 'Mornin'], ['Syrup lá dứa', 'TenTen'], ['Siro đường đen nắp cam']]],
  ['Topping', [
    ['Hạt thủy tinh lúa mạch', 'Shuangfu'], ['Hạt củ năng hồng', 'Dedu'], ['Trân châu olong'], ['Trân châu đường đen', 'Douxian'],
    ['Thạch dừa', 'Boduo'], ['Hạt sen', 'Lotus'], ['Đào ngâm', 'Boddob'], ['Vụn dừa nướng'], ['Muối thịt'], ['Cốm tươi'],
  ]],
  ['Bột', [['Bột kem trứng'], ['Bột kem béo 95A'], ['Bột kem muối'], ['Bột matcha'], ['Bột cacao'], ['Bột Phong Lan'], ['Muối hồng']]],
  ['Café', [['Cà phê hạt', 'TKG'], ['Cà phê bột', 'TKG']]],
  ['Trà', [
    ['Trà Oolong lài Hoa', 'Mixtea'], ['Trà Oolong tứ quý', 'Mixtea'], ['Hồng trà mật', 'Mixtea'], ['Trà quế hoa', 'Mixtea'],
    ['Trà gạo rang', 'Mixtea'], ['Trà olong Shan Lài', 'Mixtea'],
  ]],
];
const QUAY = [
  ['Ly - nắp', [['Ly tím 700ml'], ['Ly 360ml'], ['Ly 500ml'], ['Ly giấy'], ['Ly không logo'], ['Nắp ly 700'], ['Nắp 93'], ['Nắp ly giấy']]],
  ['Ống hút - muỗng', [['Ống hút phi 8'], ['Ống hút phi 12'], ['Thìa nhựa']]],
  ['Giấy', [['Giấy vệ sinh'], ['Giấy ăn']]],
  ['Túi', [['Túi rác nvs'], ['Túi chữ T'], ['Túi 2 ngăn'], ['Túi rác đại 50kg']]],
  ['Bao tay', [['Bao tay pha chế S'], ['Bao tay pha chế M']]],
  ['Hỗn hợp', [['Nước rửa tay'], ['Nước lau sàn'], ['Nước rửa chén'], ['Lau kính'], ['Javel'], ['Xịt phòng'], ['Sáp thơm'], ['Vim']]],
];
export const DEFAULT_STOCK_ITEMS = { bar: BAR, quay: QUAY };

/** Chi nhánh chưa có món nào trong sổ → tạo danh mục mặc định */
export function ensureStockItems(branchId, book) {
  if (q.get('SELECT 1 FROM stock_items WHERE branch_id = ? AND book = ? LIMIT 1', branchId, book)) return 0;
  let pos = 0;
  for (const [grp, list] of DEFAULT_STOCK_ITEMS[book]) {
    for (const [name, brand] of list) {
      q.run('INSERT INTO stock_items (branch_id, book, grp, name, brand, position) VALUES (?, ?, ?, ?, ?, ?)', branchId, book, grp, name, brand || null, ++pos);
    }
  }
  return pos;
}

export const activeItems = (branchId, book) =>
  q.all('SELECT * FROM stock_items WHERE branch_id = ? AND book = ? AND active = 1 ORDER BY position, id', branchId, book);
