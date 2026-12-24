// Bảng của Sổ tồn kho, Chấm công, Tài chính, Sổ bánh và Sổ tủ lạnh (db.js chạy khi khởi động).
// Không đặt lại tên bảng nằm trong danh sách "Phần đã bỏ" của db.js, vì tên đó bị xóa mỗi lần khởi động
export const BOOK_TABLES = `
-- ---- Sổ tồn kho ----
CREATE TABLE IF NOT EXISTS ingredients (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  name TEXT NOT NULL,
  unit TEXT NOT NULL,                     -- đơn vị dùng để đếm và ghi công thức: g, ml, cái
  buy_unit TEXT NOT NULL,                 -- đơn vị lúc mua: kg, thùng
  per_buy REAL NOT NULL DEFAULT 1,        -- 1 đơn vị mua = bao nhiêu đơn vị dùng
  min_qty REAL NOT NULL DEFAULT 0,
  expiry TEXT,
  supplier TEXT,
  qty REAL NOT NULL DEFAULT 0,            -- tồn và giá vốn hiện tại: kết quả tính lại từ ingredient_moves (stock/ledger.js)
  avg_cost REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS dishes (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL DEFAULT 0,
  extra_cost INTEGER NOT NULL DEFAULT 0,  -- chi phí thêm mỗi phần, vd bao bì không theo dõi trong kho
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS dish_ingredients (
  dish_id INTEGER NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
  qty REAL NOT NULL,
  PRIMARY KEY (dish_id, ingredient_id)
);

-- ---- Tài chính ----
CREATE TABLE IF NOT EXISTS funds (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  kind TEXT NOT NULL,                     -- cash | bank | pos | app
  opening INTEGER NOT NULL DEFAULT 0,
  UNIQUE (branch_id, kind)
);
CREATE TABLE IF NOT EXISTS debts (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  date TEXT NOT NULL,
  direction TEXT NOT NULL,                -- payable: quán nợ | receivable: người khác nợ quán
  partner TEXT NOT NULL,
  note TEXT,
  amount INTEGER NOT NULL,
  due TEXT,
  from_purchase INTEGER NOT NULL DEFAULT 0, -- 1 = sinh ra khi nhập kho ghi nợ
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS money_entries (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  date TEXT NOT NULL,
  kind TEXT NOT NULL,                     -- sale | income | expense | purchase | payroll | debt_in | debt_out | transfer
  category TEXT,
  amount INTEGER NOT NULL,
  fee INTEGER NOT NULL DEFAULT 0,         -- phí khi chuyển quỹ
  fund_id INTEGER NOT NULL REFERENCES funds(id),
  to_fund_id INTEGER REFERENCES funds(id),
  debt_id INTEGER REFERENCES debts(id),
  user_id INTEGER REFERENCES users(id),   -- người nhận lương
  user_name TEXT,
  period TEXT,                            -- lương của tháng nào, YYYY-MM
  channel TEXT,                           -- tai_cho | mang_di | giao_hang
  note TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_money_entries ON money_entries(branch_id, date);
CREATE TABLE IF NOT EXISTS sale_items (
  id INTEGER PRIMARY KEY,
  entry_id INTEGER NOT NULL REFERENCES money_entries(id) ON DELETE CASCADE,
  dish_id INTEGER REFERENCES dishes(id),
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  qty INTEGER NOT NULL,
  price INTEGER NOT NULL,                 -- giá lúc bán
  extra_cost INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sale_items ON sale_items(entry_id);

-- Mọi thay đổi của kho. qty và value: vào là số dương, ra là số âm
CREATE TABLE IF NOT EXISTS ingredient_moves (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
  date TEXT NOT NULL,
  phase INTEGER NOT NULL DEFAULT 1,       -- thứ tự trong ngày: 0 đầu ngày, 1 trong ngày, 2 cuối ngày
  kind TEXT NOT NULL,                     -- open | in | sale | waste | count
  qty REAL NOT NULL DEFAULT 0,
  counted REAL,                           -- số đếm thật (open, count)
  value REAL NOT NULL DEFAULT 0,
  note TEXT,
  entry_id INTEGER REFERENCES money_entries(id),
  sale_item_id INTEGER REFERENCES sale_items(id),
  debt_id INTEGER REFERENCES debts(id),
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ingredient_moves ON ingredient_moves(ingredient_id, date, phase, id);
CREATE INDEX IF NOT EXISTS idx_ingredient_moves_day ON ingredient_moves(branch_id, date);
CREATE INDEX IF NOT EXISTS idx_ingredient_moves_entry ON ingredient_moves(entry_id);

CREATE TABLE IF NOT EXISTS book_settings (
  branch_id INTEGER PRIMARY KEY REFERENCES branches(id),
  revenue_goal INTEGER NOT NULL DEFAULT 0, -- 0 = không nhắc
  cogs_pct INTEGER NOT NULL DEFAULT 38,
  labor_pct INTEGER NOT NULL DEFAULT 25,
  low_cash INTEGER NOT NULL DEFAULT 0,
  expiry_days INTEGER NOT NULL DEFAULT 7
);
CREATE TABLE IF NOT EXISTS book_log (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  user_id INTEGER REFERENCES users(id),
  user_name TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_book_log ON book_log(branch_id, id);

-- ---- Chấm công ----
-- Lương mỗi giờ để bảng riêng, không nằm trong users, để API nhân viên không bao giờ lộ
CREATE TABLE IF NOT EXISTS pay_rates (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  rate INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS work_hours (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  user_id INTEGER REFERENCES users(id),
  user_name TEXT NOT NULL,                -- giữ tên khi tài khoản bị xóa
  date TEXT NOT NULL,
  hours REAL NOT NULL DEFAULT 0,
  ot REAL NOT NULL DEFAULT 0,             -- giờ tăng ca, tính 150%
  rate INTEGER,                           -- mức lương lúc chấm; trống = chưa đặt mức
  UNIQUE (branch_id, user_id, date)
);
CREATE INDEX IF NOT EXISTS idx_work_hours ON work_hours(branch_id, date);

-- ---- Sổ bánh, Sổ tủ lạnh (modules/daily). Đứng riêng: không trừ kho, không ảnh hưởng lãi lỗ ----
CREATE TABLE IF NOT EXISTS daily_items (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  book TEXT NOT NULL,                     -- cake: loại bánh | fridge: món trong tủ lạnh
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  price INTEGER NOT NULL DEFAULT 0,       -- giá bán, chỉ dùng cho bánh
  photo TEXT,                             -- đường dẫn trong uploads/
  active INTEGER NOT NULL DEFAULT 1       -- 0 = đã ẩn, số liệu cũ vẫn giữ
);
CREATE INDEX IF NOT EXISTS idx_daily_items ON daily_items(branch_id, book);
CREATE TABLE IF NOT EXISTS daily_counts (
  item_id INTEGER NOT NULL REFERENCES daily_items(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  step TEXT NOT NULL,                     -- bánh: am sáng lấy ra | pm tối lấy thêm | left còn lại. Tủ lạnh: count
  qty REAL NOT NULL,
  user_id INTEGER REFERENCES users(id),   -- người ghi sau cùng
  user_name TEXT NOT NULL,
  at TEXT NOT NULL,
  PRIMARY KEY (item_id, date, step)
);
CREATE TABLE IF NOT EXISTS cake_closings ( -- ngày đã chốt sổ bánh: nhân viên không sửa được nữa
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  date TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id),
  user_name TEXT NOT NULL,
  at TEXT NOT NULL,
  PRIMARY KEY (branch_id, date)
);
`;
