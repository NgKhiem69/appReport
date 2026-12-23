// Cơ sở dữ liệu SQLite (node:sqlite): tạo bảng, thêm cột khi nâng cấp (addColumn), hàm q.get/all/run và tx (transaction)
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';
import { BOOK_TABLES } from './book-tables.js';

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
function dropColumns(table, names) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  for (const c of names) if (cols.includes(c)) db.exec(`ALTER TABLE ${table} DROP COLUMN ${c}`);
}
addColumn('branches', 'zalo_group_name', 'TEXT');
addColumn('branches', 'zalo_notify_open', 'INTEGER NOT NULL DEFAULT 1');
addColumn('branches', 'zalo_notify_remind', 'INTEGER NOT NULL DEFAULT 1');
addColumn('branches', 'zalo_notify_result', 'INTEGER NOT NULL DEFAULT 1');
addColumn('sessions', 'reminded_at', 'TEXT');
addColumn('sessions', 'missed_notified_at', 'TEXT');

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
// Khung cùng nhóm (vd 8 khung pha chế) dùng chung hạng mục + ảnh mẫu
addColumn('slots', 'item_group', 'TEXT');
addColumn('slots', 'group_name', 'TEXT');
addColumn('slots', 'moment', 'TEXT'); // dau | giua | cuoi (thời điểm trong ca)
addColumn('slots', 'shift_no', 'INTEGER'); // số của ca (branchShifts → no)
db.exec(`
-- Chuông thông báo. audience: 'manager' | 'role:barista' | 'user:12'
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY,
  ref TEXT NOT NULL,
  audience TEXT NOT NULL,
  branch_id INTEGER,
  category TEXT NOT NULL,          -- ve_sinh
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
addColumn('branches', 'shifts_json', 'TEXT'); // ca làm riêng của chi nhánh, trống = 4 ca mặc định (xem manage/shifts.js)
addColumn('sessions', 'quiet', 'INTEGER NOT NULL DEFAULT 0'); // 1 = khung tạo ra sau khi đã hết giờ chụp (vừa đổi ca), không báo quên
addColumn('notification_seen', 'cleared', 'INTEGER NOT NULL DEFAULT 0'); // người dùng bấm xóa khỏi chuông của mình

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
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
`);

// ---- Phần đã bỏ (12/2026): xóa bảng, cột, thông báo, file cũ. Chạy nhiều lần không sao ----
//   Trợ lý AI hỏi đáp; sổ tồn bar, sổ tồn quầy, chốt ca thu ngân (Sổ tồn kho đã làm lại từ đầu, xem book-tables.js)
{
  const tables = [
    'ai_chats', 'ai_knowledge',
    // Bảng con trước, bảng cha sau vì có khóa ngoại
    'cash_edit_requests', 'cash_closing_stock', 'cash_closing_stock_legacy', 'cash_closings', 'cash_closings_legacy', 'cash_shifts', 'cash_exports', 'dry_items',
    'stock_changes', 'stock_edit_requests', 'stock_lines', 'stock_sheets', 'stock_items', 'stock_exports',
  ];
  const old = tables.filter((t) => db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t));
  for (const t of old) db.exec(`DROP TABLE ${t}`);
  dropColumns('users', ['zalo_uid', 'zalo_link_code', 'zalo_link_until']);
  dropColumns('branches', ['book_bar', 'book_quay', 'book_cash', 'zalo_notify_cash', 'zalo_notify_stock']);
  dropColumns('slots', ['cash_close']);
  db.exec(`
    DELETE FROM meta WHERE key LIKE 'ai\\_%' ESCAPE '\\' OR key = 'stock_catalog';
    DELETE FROM notification_seen WHERE notification_id IN (SELECT id FROM notifications WHERE category IN ('hoi_dap', 'thu_ngan', 'so_ton'));
    DELETE FROM notifications WHERE category IN ('hoi_dap', 'thu_ngan', 'so_ton');
    DELETE FROM zalo_logs WHERE kind LIKE 'cash\\_%' ESCAPE '\\' OR kind LIKE 'stock\\_%' ESCAPE '\\';
  `);
  fs.rmSync(path.join(DATA_DIR, 'exports'), { recursive: true, force: true }); // file Excel tháng của sổ cũ
  if (old.length) db.exec('VACUUM'); // thu gọn file, dữ liệu đã xóa không còn nằm lại
}

db.exec(BOOK_TABLES); // Sổ tồn kho, Chấm công, Tài chính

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
