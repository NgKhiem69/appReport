# Bản đồ code – Hệ thống quản trị (ShiftReport)

Tài liệu này dùng để trả lời nhanh câu hỏi **"phần này nằm ở đâu?"**. Đường dẫn tính từ thư mục `ShiftReport/`.
Mọi file code đều có **1 dòng chú thích ở đầu** nói file đó làm gì.

---

## 1. Nhìn tổng thể

```
Điện thoại / máy tính (trình duyệt)
        │  React (web/src)          ← giao diện
        ▼
  /api/...  Express (server/src)    ← xử lý nghiệp vụ, phân quyền
        │
        ├── SQLite  server/data/app.db        ← toàn bộ dữ liệu (1 file)
        ├── Ảnh     server/data/uploads/       ← ảnh mẫu, ảnh nhân viên nộp
        ├── Gemini AI   (so ảnh nộp với ảnh mẫu)
        └── Zalo        (gửi tin vào nhóm chi nhánh)
```

Khởi động: `server/src/index.js` → tạo app ở `server/src/core/app.js` (gắn các API) → bật lịch chạy tự động ở `server/src/core/scheduler.js`.

## 2. Quy ước chia code (giống nhau ở mọi module)

Code chia theo **nghiệp vụ**: mỗi thư mục trong `server/src/modules/` là một việc. Trong mỗi module, tên file cho biết vai trò:

| File | Vai trò | Ví dụ |
|---|---|---|
| `routes.js` | Khai báo API (đường dẫn, quyền, đọc dữ liệu gửi lên) | `modules/stock/routes.js` |
| File theo việc | Đọc / ghi dữ liệu, tính toán của 1 việc | `modules/stock/ledger.js` (sổ kho), `modules/money/funds.js` (quỹ) |
| `checks.js` | **Luật kiểm tra** bằng tính toán (không cần AI) | `modules/reports/checks.js` |
| `ai.js` | Gọi Gemini AI | `modules/reports/ai.js` |
| `*.test.js` | Test tự động (node:test), chạy `npm test` | `modules/money/money.test.js` |

Web chia **cùng tên module**: `web/src/modules/stock/` là giao diện của `server/src/modules/stock/`.
Phần dùng chung: `server/src/core/` (cơ sở dữ liệu, đăng nhập, giờ VN, ảnh, lịch) và `web/src/core/` (khung app, menu, gọi API).

## 3. Chức năng → file

| Chức năng (menu trên web) | Server | Web | Bảng dữ liệu |
|---|---|---|---|
| Đăng nhập, tài khoản | `modules/auth/routes.js`, `core/auth.js` | `modules/auth/Login.jsx`, `Account.jsx` | `users` |
| Việc hôm nay, Danh sách báo cáo | `modules/reports/routes.js`, `sessions.js` | `modules/reports/Today.jsx`, `Reports.jsx` | `sessions` |
| Nộp ảnh báo cáo + checklist | `modules/reports/routes.js` | `modules/reports/Session.jsx`, `session/ItemCard.jsx`, `session/ChecklistCard.jsx` | `submissions`, `submission_photos` |
| AI chấm ảnh, cờ cảnh báo | `modules/reports/ai.js`, `checks.js` | `modules/reports/session/AiBox.jsx` | `submission_photos` |
| Duyệt báo cáo | `modules/reports/reviews.routes.js` | `modules/reports/ReviewQueue.jsx` | `submissions` |
| Sổ tồn kho: nguyên liệu, nhập, hủy, kiểm kê | `modules/stock/routes.js`, `ledger.js` | `modules/stock/Stock.jsx`, `Items.jsx`, `PurchaseSheet.jsx`, `CountSheet.jsx`, `Moves.jsx` | `ingredients`, `ingredient_moves` |
| Món và công thức | `modules/stock/dishes.js` | `modules/stock/Dishes.jsx` | `dishes`, `dish_ingredients` |
| Chấm công, mức lương, trả lương | `modules/hours/routes.js` | `modules/hours/Hours.jsx`, `Month.jsx` | `work_hours`, `pay_rates` |
| Bán hàng, thu chi, chuyển quỹ | `modules/money/entries.js`, `funds.js` | `modules/money/Entries.jsx`, `SaleSheet.jsx`, `Funds.jsx` | `money_entries`, `sale_items`, `funds` |
| Công nợ | `modules/money/debts.js` | `modules/money/Debts.jsx` | `debts` |
| Lãi lỗ, nhắc nhở | `modules/money/report.js`, `alerts.js` | `modules/money/Report.jsx`, `AlertSheet.jsx` | `book_settings` |
| Khung & ảnh mẫu, checklist | `modules/manage/slot-groups.js`, `slots.js`, `shifts.js`, `checklists.js` | `modules/manage/ManageSlots.jsx`, `slots/*` | `slots`, `slot_items`, `slot_checklist` |
| Nhân viên, chi nhánh | `modules/manage/users.js`, `branches.js` | `modules/manage/ManageStaff.jsx`, `Branches.jsx` | `users`, `branches` |
| Chuông thông báo | `modules/notifications/service.js`, `events.js` | `core/Bell.jsx` | `notifications`, `notification_seen` |
| Kết nối Zalo, gửi tin | `modules/zalo/client.js`, `notify.js`, `messages.js` | `modules/zalo/ZaloPage.jsx` | `zalo_logs` |

## 4. Muốn hiểu phần nào → mở file nào

| Câu hỏi | Mở file |
|---|---|
| Dữ liệu lưu ở đâu, có những bảng nào? | `server/src/core/db.js` (tạo bảng ở đầu file, hàm `q` và `tx` ở cuối) |
| Đăng nhập, phân quyền làm thế nào? | `server/src/core/auth.js` – `auth`, `requireManager`, `requireAdmin`, `canAccessBranch` |
| Nhân viên chỉ thấy chi nhánh mình ở đâu? | `canAccessBranch` trong `core/auth.js`; kho, chấm công và tài chính dùng `bookBranch` trong `core/book.js` (quản trị chọn được chi nhánh, người khác luôn bị ép về chi nhánh của mình) |
| AI so ảnh với ảnh mẫu thế nào? | `server/src/modules/reports/ai.js` – hàm `comparePhotos` |
| Làm sao biết ảnh nộp ngoài giờ / trùng ảnh cũ? | `server/src/modules/reports/checks.js` – `computeFlags`; mã băm ảnh ở `core/images.js` |
| AI hết lượt / mất mạng thì sao? | `modules/reports/checks.js` – `enqueueAi`, `resumePendingAi` (chạy lại khi khởi động); quản lý vẫn duyệt tay |
| Lãi được tính thế nào? | `modules/money/report.js`: doanh thu + thu khác - giá vốn - chi phí - hao hụt - lương theo giờ công |
| Số dư quỹ lấy từ đâu? | `modules/money/funds.js`: số đầu kỳ cộng trừ mọi dòng trong `money_entries`, không lưu sẵn |
| Tồn kho và giá vốn bình quân tính ở đâu? | `modules/stock/ledger.js` – hàm `replay`: đọc lại mọi dòng `ingredient_moves` theo thứ tự ngày |
| Mỗi ngày tự tạo ca / phiên lúc nào? | `server/src/core/scheduler.js` (mỗi phút) → `modules/reports/sessions.js` – `ensureSessionsForDate` |
| Giờ mở, hạn gửi của từng ca? | `modules/reports/sessions.js` – `sessionTimes` |
| Tin Zalo gửi từ đâu? | `modules/zalo/notify.js` (`zaloTick`); kết nối Zalo: `modules/zalo/client.js` |
| Thông báo chuông tạo ở đâu? | `modules/notifications/events.js` và `service.js` – hàm `notify` |
| Ảnh cũ có bị xóa không? | `core/scheduler.js` – `cleanupOldPhotos` (giữ 48 giờ, đổi ở `core/config.js`) |
| Test ở đâu, chạy thế nào? | `server/src/modules/*/*.test.js`, công cụ test chung `core/testing.js`; chạy `cd server; npm test` |
| Giao diện chia trang ở đâu? | `web/src/core/App.jsx` (định tuyến), `web/src/core/shell/` (menu theo vai trò ở `nav.js`) |
| Triển khai lên máy chủ? | `DEPLOY.md`, thư mục `deploy/` (systemd, Caddy HTTPS, sao lưu, cập nhật) |

## 5. Danh sách API

Gắn vào app ở `server/src/core/app.js`.

| Tiền tố | File | Việc chính |
|---|---|---|
| `/api/auth` | `modules/auth/routes.js` | `POST /login`, `GET/PUT /me`, `POST /pin` |
| `/api/sessions` | `modules/reports/routes.js` | danh sách phiên, `GET /:code`, nộp ảnh `POST /:code/items/:itemId/photo`, `PUT /:code/checklist`, `POST /:code/submit` |
| `/api/reviews` | `modules/reports/reviews.routes.js` | hàng chờ duyệt, `POST /:id` (Đạt / Không đạt) |
| `/api/stock` | `modules/stock/routes.js` | tồn kho, `/ingredients`, `/purchases`, `/waste`, `/counts`, `/moves`, `/dishes` |
| `/api/hours` | `modules/hours/routes.js` | `/day`, `/month`; quản trị: `/rates/:userId`, `/pay` |
| `/api/money` | `modules/money/routes.js` | chỉ quản trị: `/sales`, `/entries`, `/funds`, `/transfers`, `/debts`, `/report`, `/settings`, `/log` |
| `/api/notifications` | `modules/notifications/routes.js` | chuông: danh sách, đã xem, xóa |
| `/api/zalo` | `modules/zalo/routes.js` | đăng nhập QR, chọn nhóm, gửi thử, gửi tin phiên |
| `/api/...` | `modules/manage/*.js` | `/branches`, `/users`, `/slot-groups`, `/slots`, `/items`, `/checklist-templates` |

## 6. Các bảng dữ liệu (SQLite)

Tạo trong `server/src/core/db.js`; nhóm kho, chấm công, tài chính ở `server/src/core/book-tables.js`.

| Nhóm | Bảng | Lưu gì |
|---|---|---|
| Tổ chức | `branches`, `users` | chi nhánh; nhân viên (vai trò, mật khẩu đã mã hóa, Zalo) |
| Báo cáo ảnh | `slots`, `slot_items`, `slot_checklist` | khung báo cáo, hạng mục ảnh + ảnh mẫu, checklist |
| | `sessions`, `submissions`, `submission_photos` | phiên mỗi ngày, lần nộp, từng ảnh + kết quả AI |
| Kho | `ingredients`, `ingredient_moves`, `dishes`, `dish_ingredients` | nguyên liệu; mỗi lần nhập, bán, hủy, kiểm kê là 1 dòng; món và công thức |
| Chấm công | `work_hours`, `pay_rates` | giờ làm từng ngày; mức lương theo ngày áp dụng |
| Tài chính | `money_entries`, `sale_items`, `funds`, `debts`, `book_settings`, `book_log` | mọi khoản thu chi; món trong từng đơn; 4 quỹ; công nợ; mức nhắc; ai vừa làm gì |
| Thông báo | `notifications`, `notification_seen`, `zalo_logs` | chuông, ai đã xem, tin Zalo đã gửi |
| Khác | `meta` | cài đặt nhỏ |

## 7. Xem dữ liệu SQLite

Toàn bộ dữ liệu nằm trong **1 file**: `server/data/app.db` (trên máy chủ: `/opt/shiftreport/server/data/app.db`).

### Trong code
- Mở file: `server/src/core/db.js` dòng đầu – `new DatabaseSync(DB_FILE)` (SQLite có sẵn trong Node, không cần cài thêm).
- Mọi chỗ đọc / ghi dùng 3 hàm `q.get`, `q.all`, `q.run`, ví dụ trong `modules/money/debts.js`:
  ```js
  q.get('SELECT * FROM debts WHERE id = ?', id);
  ```

### Trên máy (dữ liệu chạy thử)
- Lệnh có sẵn, **chỉ đọc**, tự che mật khẩu:
  ```powershell
  cd server; npm run db                          # danh sách bảng + số dòng
  cd server; npm run db -- money_entries          # 20 dòng mới nhất của 1 bảng
  cd server; npm run db -- "SELECT date, kind, amount FROM money_entries ORDER BY date DESC LIMIT 5"
  ```
- Hoặc xem bằng giao diện: cài tiện ích **SQLite Viewer** trong VS Code rồi bấm vào `server/data/app.db`, hoặc dùng phần mềm **DB Browser for SQLite**.

### Trên web thật (máy chủ VPS)
- Đăng nhập máy chủ bằng SSH rồi chạy:
  ```bash
  cd /opt/shiftreport/server && sudo -u shiftreport npm run db
  cd /opt/shiftreport/server && sudo -u shiftreport npm run db -- stock_sheets
  ```
- Muốn xem bằng DB Browser trên máy tính: mỗi lần cập nhật, `deploy/update.sh` đã sao lưu một bản vào `/opt/shiftreport-backup/app-<ngày giờ>.db` (cũng có thể tự chạy `/usr/local/bin/shiftreport-backup`). Tải bản sao đó về (vd bằng WinSCP) rồi mở. Không tải trực tiếp `app.db` khi app đang chạy.

## 8. Lệnh hay dùng (thư mục `server`)

| Lệnh | Việc |
|---|---|
| `npm run dev` | chạy server khi phát triển |
| `npm test` | chạy toàn bộ test tự động |
| `npm run seed` / `npm run seed:reset` | tạo dữ liệu mẫu / xóa sạch rồi tạo lại |
| `npm run seed:history -- --branch Moonlight --from 2026-11-01 --to 2026-11-30` | tạo dữ liệu lịch sử sổ tồn + chốt ca |
| `npm run db` | xem dữ liệu SQLite (chỉ đọc) |
