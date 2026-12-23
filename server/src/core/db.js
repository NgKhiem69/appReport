// Cơ sở dữ liệu SQLite (node:sqlite): tạo bảng, thêm cột khi nâng cấp (addColumn), hàm q.get/all/run và tx (transaction)
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { DATA_DIR } from './config.js';

export const DB_FILE = path.join(DATA_DIR, 'app.db');
export const db = new DatabaseSync(DB_FILE);

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS branches (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT,
  zalo_group_id TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  pin_hash TEXT NOT NULL,
  roles TEXT NOT NULL,              -- vd 'manager' hoặc 'barista,cashier'
  branch_id INTEGER REFERENCES branches(id),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Khung báo cáo lặp lại hằng ngày
CREATE TABLE IF NOT EXISTS slots (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  name TEXT NOT NULL,
  role TEXT NOT NULL,               -- barista | server | cashier
  start_time TEXT NOT NULL,         -- 'HH:mm'
  deadline_min INTEGER NOT NULL DEFAULT 15,
  late_min INTEGER NOT NULL DEFAULT 60,
  weekdays TEXT NOT NULL DEFAULT '0123456', -- 0 = CN, 1 = T2 ...
  active INTEGER NOT NULL DEFAULT 1,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now'))
);

-- Hạng mục cần chụp + ảnh mẫu (thuộc tài khoản quản lý đã đăng)
CREATE TABLE IF NOT EXISTS slot_items (
  id INTEGER PRIMARY KEY,
  slot_id INTEGER NOT NULL REFERENCES slots(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  criteria TEXT,
  sample_path TEXT,
  sample_owner_id INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now'))
);

-- Phiên báo cáo của một khung trong một ngày
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY,
  slot_id INTEGER NOT NULL REFERENCES slots(id),
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  date TEXT NOT NULL,               -- 'YYYY-MM-DD' giờ VN
  code TEXT NOT NULL UNIQUE,
  slot_name TEXT NOT NULL,
  role TEXT NOT NULL,
  opens_at TEXT NOT NULL,           -- ISO UTC
  deadline_at TEXT NOT NULL,
  closes_at TEXT NOT NULL,
  notified_at TEXT,
  UNIQUE (slot_id, date)
);

CREATE TABLE IF NOT EXISTS submissions (
  id INTEGER PRIMARY KEY,
  session_id INTEGER NOT NULL UNIQUE REFERENCES sessions(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'draft',  -- draft | pending | approved | rejected
  submitted_at TEXT,
  timeliness TEXT,                        -- dung_han | tre
  reviewer_id INTEGER REFERENCES users(id),
  reviewed_at TEXT,
  review_note TEXT
);

CREATE TABLE IF NOT EXISTS submission_photos (
  id INTEGER PRIMARY KEY,
  submission_id INTEGER NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL,
  item_title TEXT,
  uploader_id INTEGER REFERENCES users(id),
  path TEXT,
  file_hash TEXT,
  hash_dup INTEGER NOT NULL DEFAULT 0,
  uploaded_at TEXT NOT NULL,
  ai_status TEXT NOT NULL DEFAULT 'pending',  -- pending | done | error | skipped
  ai_score INTEGER,
  ai_verdict TEXT,                            -- dat | xem_lai
  ai_reason TEXT,
  stamp_json TEXT,
  stamp_code TEXT,
  flags TEXT,
  manager_verdict TEXT,                       -- dat | khong_dat
  deleted_at TEXT,
  UNIQUE (submission_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_sessions_date ON sessions(date, branch_id);
CREATE INDEX IF NOT EXISTS idx_photos_hash ON submission_photos(file_hash);
CREATE INDEX IF NOT EXISTS idx_photos_code ON submission_photos(stamp_code);
`);

// ---- Nâng cấp CSDL cũ: thêm cột nếu chưa có ----
function addColumn(table, col, def) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (cols.includes(col)) return false;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
  return true;
}
addColumn('branches', 'zalo_group_name', 'TEXT');
addColumn('branches', 'zalo_notify_open', 'INTEGER NOT NULL DEFAULT 1');
addColumn('branches', 'zalo_notify_remind', 'INTEGER NOT NULL DEFAULT 1');
addColumn('branches', 'zalo_notify_result', 'INTEGER NOT NULL DEFAULT 1');
addColumn('sessions', 'reminded_at', 'TEXT');
addColumn('sessions', 'missed_notified_at', 'TEXT');
addColumn('slots', 'cash_close', 'INTEGER NOT NULL DEFAULT 0'); // khung có form chốt ca thu ngân

// ---- Chốt ca thu ngân ----
// Chốt ca thu ngân trước đây gắn với phiên của khung ảnh (session_id). Nay tách riêng: dùng ca thu ngân (cash_shifts).
{
  const old = db.prepare('PRAGMA table_info(cash_closings)').all().map((c) => c.name);
  if (old.includes('session_id')) {
    const n = db.prepare('SELECT COUNT(*) AS n FROM cash_closings').get().n;
    db.exec('PRAGMA foreign_keys = OFF');
    if (n) db.exec('ALTER TABLE cash_closing_stock RENAME TO cash_closing_stock_legacy; ALTER TABLE cash_closings RENAME TO cash_closings_legacy;');
    else db.exec('DROP TABLE IF EXISTS cash_closing_stock; DROP TABLE cash_closings;');
    db.exec('PRAGMA foreign_keys = ON');
  }
}
db.exec(`
CREATE TABLE IF NOT EXISTS dry_items (       -- danh mục đồ khô (sổ đồ khô) theo chi nhánh
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
-- Ca chốt của thu ngân: 4 ca/ngày mỗi chi nhánh, không liên quan tới khung ảnh
CREATE TABLE IF NOT EXISTS cash_shifts (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  date TEXT NOT NULL,
  shift_no INTEGER NOT NULL,
  code TEXT NOT NULL UNIQUE,
  slot_name TEXT NOT NULL,       -- vd "Chốt ca 18h00-24h00"
  opens_at TEXT NOT NULL, deadline_at TEXT NOT NULL, closes_at TEXT NOT NULL,
  UNIQUE (branch_id, date, shift_no)
);
CREATE TABLE IF NOT EXISTS cash_closings (
  id INTEGER PRIMARY KEY,
  shift_id INTEGER NOT NULL UNIQUE REFERENCES cash_shifts(id),
  branch_id INTEGER NOT NULL,
  user_id INTEGER,
  opening_cash INTEGER, cash_sales INTEGER, transfer INTEGER, delivery_app INTEGER, other_income INTEGER,
  expenses INTEGER, discount_bills INTEGER, discount_amount INTEGER, cash_moved INTEGER, closing_cash INTEGER,
  note TEXT,
  stock_match INTEGER,        -- quản lý/kế toán xác nhận: 1 khớp, 0 không khớp, NULL chưa xác nhận
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS cash_closing_stock (
  closing_id INTEGER NOT NULL REFERENCES cash_closings(id),
  item_id INTEGER NOT NULL,
  item_name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  opening INTEGER, imported INTEGER, actual INTEGER,
  PRIMARY KEY (closing_id, item_id)
);
`);

db.exec(`
CREATE TABLE IF NOT EXISTS zalo_logs (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER,
  session_id INTEGER,
  kind TEXT NOT NULL,     -- open | remind | missed | result | test | manual
  group_id TEXT,
  ok INTEGER NOT NULL,
  error TEXT,
  preview TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_zalo_logs_time ON zalo_logs(created_at);
`);
// Chốt ca tách riêng khỏi báo cáo ảnh: có trạng thái riêng
addColumn('cash_closings', 'status', "TEXT NOT NULL DEFAULT 'draft'"); // draft | submitted | confirmed
addColumn('cash_closings', 'submitted_at', 'TEXT');
addColumn('cash_closings', 'confirmed_by', 'INTEGER');
addColumn('cash_closings', 'confirmed_at', 'TEXT');
addColumn('cash_closings', 'confirm_note', 'TEXT');
// Khung cùng nhóm (vd 8 khung pha chế) dùng chung hạng mục + ảnh mẫu
addColumn('slots', 'item_group', 'TEXT');
addColumn('slots', 'group_name', 'TEXT');
addColumn('slots', 'moment', 'TEXT'); // dau | giua | cuoi (thời điểm trong ca)
addColumn('slots', 'shift_no', 'INTEGER'); // 0..3: ca 00h-06h … 18h-24h
// Chốt ca: kết quả kiểm tra lỗi, AI giải thích, yêu cầu sửa, đếm mệnh giá
addColumn('cash_closings', 'issues_json', 'TEXT');
addColumn('cash_closings', 'ai_status', 'TEXT'); // pending | done | error | skipped
addColumn('cash_closings', 'ai_note', 'TEXT'); // JSON {summary, causes[]}
addColumn('cash_closings', 'fix_deadline', 'TEXT');
addColumn('cash_closings', 'fix_requested_by', 'INTEGER');
addColumn('cash_closings', 'edit_count', 'INTEGER NOT NULL DEFAULT 0');
addColumn('cash_closings', 'cash_counts', 'TEXT'); // JSON {mệnh giá: số tờ}
// Báo chốt ca lệch vào nhóm Zalo: lấy theo cài đặt "báo kết quả" hiện có
if (addColumn('branches', 'zalo_notify_cash', 'INTEGER NOT NULL DEFAULT 1')) db.exec('UPDATE branches SET zalo_notify_cash = zalo_notify_result');

// ---- Sổ tồn bar / sổ tồn quầy: mỗi chi nhánh mỗi ngày 1 phiếu cho mỗi sổ ----
db.exec(`
CREATE TABLE IF NOT EXISTS stock_items (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  book TEXT NOT NULL,              -- bar | quay
  grp TEXT,                        -- nhóm, vd Đường, Sữa hạt, Ly - nắp
  name TEXT NOT NULL,
  brand TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS stock_sheets (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  book TEXT NOT NULL,
  date TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  opens_at TEXT NOT NULL, deadline_at TEXT NOT NULL, closes_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft', -- draft | submitted | confirmed
  user_id INTEGER, submitted_at TEXT, note TEXT,
  issues_json TEXT, ai_status TEXT, ai_note TEXT,
  confirmed_by INTEGER, confirmed_at TEXT, confirm_note TEXT,
  fix_deadline TEXT, edit_count INTEGER NOT NULL DEFAULT 0,
  zalo_open_at TEXT, missed_at TEXT, updated_at TEXT,
  UNIQUE (branch_id, book, date)
);
CREATE TABLE IF NOT EXISTS stock_lines (
  sheet_id INTEGER NOT NULL REFERENCES stock_sheets(id),
  item_id INTEGER NOT NULL,
  grp TEXT, item_name TEXT NOT NULL, brand TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  opening REAL, imported REAL, exported REAL, closing REAL, note TEXT,
  PRIMARY KEY (sheet_id, item_id)
);

-- Chuông thông báo. audience: 'manager' | 'role:barista' | 'user:12'
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY,
  ref TEXT NOT NULL,
  audience TEXT NOT NULL,
  branch_id INTEGER,
  category TEXT NOT NULL,          -- ve_sinh | thu_ngan | so_ton
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  needs_action INTEGER NOT NULL DEFAULT 0,
  handled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (ref, audience)
);
CREATE INDEX IF NOT EXISTS idx_notifications_time ON notifications(created_at);
CREATE TABLE IF NOT EXISTS notification_seen (
  notification_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  seen_at TEXT NOT NULL,
  PRIMARY KEY (notification_id, user_id)
);
`);
addColumn('branches', 'zalo_notify_stock', 'INTEGER NOT NULL DEFAULT 0'); // báo sổ tồn vào nhóm Zalo
// Công tắc sổ theo chi nhánh: 1 = dùng, 0 = ẩn (xem core/books.js)
for (const k of ['bar', 'quay', 'cash']) addColumn('branches', 'book_' + k, 'INTEGER NOT NULL DEFAULT 1');
addColumn('notification_seen', 'cleared', 'INTEGER NOT NULL DEFAULT 0'); // người dùng bấm xóa khỏi chuông của mình

// Trợ lý AI hỏi đáp (trong app + Zalo)
addColumn('users', 'zalo_uid', 'TEXT');            // tài khoản Zalo đã liên kết (nhắn bot trên Zalo)
addColumn('users', 'zalo_link_code', 'TEXT');      // mã 6 số để liên kết, hết hạn sau 15 phút
addColumn('users', 'zalo_link_until', 'TEXT');
addColumn('users', 'email', 'TEXT');
// Checklist của khung (dùng chung theo nhóm khung) + kết quả tích khi nộp
db.exec(`CREATE TABLE IF NOT EXISTS slot_checklist (
  id INTEGER PRIMARY KEY,
  list_key TEXT NOT NULL,   -- item_group của nhóm khung, hoặc 'slot:<id>'
  position INTEGER NOT NULL DEFAULT 0,
  text TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_slot_checklist ON slot_checklist(list_key, position);`);
addColumn('submissions', 'checks_json', 'TEXT'); // [{ id, text, done }]
addColumn('submissions', 'incident', 'TEXT');    // sự cố nhân viên ghi khi nộp               // Gmail liên hệ
addColumn('users', 'birthday', 'TEXT');            // ngày sinh YYYY-MM-DD (nhân viên tự điền)
addColumn('users', 'address', 'TEXT');             // địa chỉ liên hệ
addColumn('users', 'avatar', 'TEXT');              // ảnh đại diện (đường dẫn trong uploads/avatars)
db.exec(`
-- Kiến thức quản lý soạn cho AI (quy định quán, cách làm…). branch_id NULL = mọi chi nhánh
CREATE TABLE IF NOT EXISTS ai_knowledge (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  updated_by INTEGER, updated_at TEXT NOT NULL
);
-- Lịch sử hỏi đáp. role: user | assistant | manager (quản lý trả lời câu AI chuyển lên)
CREATE TABLE IF NOT EXISTS ai_chats (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  channel TEXT NOT NULL DEFAULT 'web',   -- web | zalo
  role TEXT NOT NULL,
  text TEXT NOT NULL,
  escalated INTEGER NOT NULL DEFAULT 0,  -- câu hỏi AI chưa trả lời được → chuyển quản lý
  answered INTEGER NOT NULL DEFAULT 0,   -- quản lý đã trả lời
  zalo_thread TEXT, zalo_group INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,     -- người dùng bấm xóa lịch sử (quản lý vẫn thấy câu chuyển lên)
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_chats_user ON ai_chats(user_id, id);
`);
db.exec(`
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
-- Nhân viên xin sửa sổ đã khóa (đã xác nhận / ngày cũ); quản lý duyệt thì người đó được sửa đến hết hạn
CREATE TABLE IF NOT EXISTS cash_edit_requests (
  id INTEGER PRIMARY KEY,
  closing_id INTEGER NOT NULL REFERENCES cash_closings(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | approved | rejected
  decided_by INTEGER, decided_at TEXT, decide_note TEXT,
  until TEXT,                               -- được sửa đến lúc này
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stock_edit_requests (
  id INTEGER PRIMARY KEY,
  sheet_id INTEGER NOT NULL REFERENCES stock_sheets(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | approved | rejected
  decided_by INTEGER, decided_at TEXT, decide_note TEXT,
  until TEXT,                               -- được sửa đến lúc này
  created_at TEXT NOT NULL
);
-- File Excel tổng hợp sổ tồn mỗi tháng (sau khi tổng hợp, dữ liệu tháng đó được dọn)
CREATE TABLE IF NOT EXISTS stock_exports (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  month TEXT NOT NULL,             -- YYYY-MM
  file TEXT NOT NULL,              -- tên file trong data/exports
  sheet_count INTEGER NOT NULL DEFAULT 0,
  removed_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (branch_id, month)
);
-- File Excel tổng hợp chốt ca thu ngân mỗi tháng (dữ liệu phiếu vẫn giữ nguyên)
CREATE TABLE IF NOT EXISTS cash_exports (
  id INTEGER PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  month TEXT NOT NULL,             -- YYYY-MM
  file TEXT NOT NULL,              -- tên file trong data/exports
  closing_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (branch_id, month)
);
-- Lịch sử chỉnh sửa sổ tồn sau khi gửi (ai sửa, sửa gì)
CREATE TABLE IF NOT EXISTS stock_changes (
  id INTEGER PRIMARY KEY,
  sheet_id INTEGER NOT NULL REFERENCES stock_sheets(id),
  user_id INTEGER, user_name TEXT, is_manager INTEGER NOT NULL DEFAULT 0,
  changes_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`);

export const q = {
  get: (sql, ...p) => db.prepare(sql).get(...p),
  all: (sql, ...p) => db.prepare(sql).all(...p),
  run: (sql, ...p) => db.prepare(sql).run(...p),
};

export function tx(fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
