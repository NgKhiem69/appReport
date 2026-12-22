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
        ├── Excel   server/data/exports/       ← file Excel sổ tồn + chốt ca theo tháng
        ├── Gemini AI   (so ảnh, giải thích lỗi, trợ lý hỏi đáp)
        └── Zalo        (gửi tin vào nhóm, bot trả lời)
```

Khởi động: `server/src/index.js` → tạo app ở `server/src/core/app.js` (gắn các API) → bật lịch chạy tự động ở `server/src/core/scheduler.js`.

## 2. Quy ước chia code (giống nhau ở mọi module)

Code chia theo **nghiệp vụ**: mỗi thư mục trong `server/src/modules/` là một việc. Trong mỗi module, tên file cho biết vai trò:

| File | Vai trò | Ví dụ |
|---|---|---|
| `routes.js` | Khai báo API (đường dẫn, quyền, đọc dữ liệu gửi lên) | `modules/cash/routes.js` |
| `service.js` | Đọc / ghi dữ liệu, tính toán | `modules/cash/service.js` |
| `checks.js` | **Luật kiểm tra lỗi** bằng tính toán (không cần AI) | `modules/cash/checks.js` |
| `ai.js` | Gọi Gemini AI | `modules/reports/ai.js` |
| `workflow.js` | Gửi → báo quản lý → xác nhận / yêu cầu sửa | `modules/stock/workflow.js` |
| `requests.js` | Nhân viên xin sửa, quản lý duyệt | `modules/cash/requests.js` |
| `*.test.js` | Test tự động (node:test), chạy `npm test` | `modules/cash/cash.test.js` |

Web chia **cùng tên module**: `web/src/modules/cash/` là giao diện của `server/src/modules/cash/`.
Phần dùng chung: `server/src/core/` (cơ sở dữ liệu, đăng nhập, giờ VN, ảnh, lịch) và `web/src/core/` (khung app, menu, gọi API).

## 3. Chức năng → file

| Chức năng (menu trên web) | Server | Web | Bảng dữ liệu |
|---|---|---|---|
| Đăng nhập, tài khoản | `modules/auth/routes.js`, `core/auth.js` | `modules/auth/Login.jsx`, `Account.jsx` | `users` |
| Việc hôm nay, Danh sách báo cáo | `modules/reports/routes.js`, `sessions.js` | `modules/reports/Today.jsx`, `Reports.jsx` | `sessions` |
| Nộp ảnh báo cáo + checklist | `modules/reports/routes.js` | `modules/reports/Session.jsx`, `session/ItemCard.jsx`, `session/ChecklistCard.jsx` | `submissions`, `submission_photos` |
| AI chấm ảnh, cờ cảnh báo | `modules/reports/ai.js`, `checks.js` | `modules/reports/session/AiBox.jsx` | `submission_photos` |
| Duyệt báo cáo | `modules/reports/reviews.routes.js` | `modules/reports/ReviewQueue.jsx` | `submissions` |
| Thu ngân – chốt ca | `modules/cash/routes.js`, `service.js`, `checks.js`, `workflow.js` | `modules/cash/Cashier.jsx`, `ClosingForm.jsx`, `form/*` | `cash_shifts`, `cash_closings` |
| Thu ngân – lịch tháng (bấm ngày xem các ca) | `modules/cash/routes.js` – `GET /month` | `modules/cash/MonthView.jsx`, `DayShifts.jsx` | `cash_shifts`, `cash_closings` |
| Thu ngân – lịch sử theo ngày | `modules/cash/routes.js` – `GET /month` | `modules/cash/DayHistory.jsx` | `cash_shifts`, `cash_closings` |
| Thu ngân – sổ đồ khô | `modules/cash/service.js`, `checks.js`, `modules/manage/dry-items.js` | `modules/cash/form/StockCards.jsx`, `manage/slots/DryItems.jsx` | `dry_items`, `cash_closing_stock` |
| Xin sửa chốt ca / sổ tồn | `modules/cash/requests.js`, `modules/stock/requests.js` | `modules/stock/EditRequest.jsx` | `cash_edit_requests`, `stock_edit_requests` |
| Sổ tồn bar / quầy | `modules/stock/routes.js`, `service.js`, `checks.js`, `workflow.js`, `items.js` | `modules/stock/StockBook.jsx`, `StockSheet.jsx`, `LineCard.jsx` | `stock_items`, `stock_sheets`, `stock_lines`, `stock_changes` |
| Xuất Excel tháng, in PDF | `modules/stock/exports.js` | `modules/stock/MonthExports.jsx`, `StockPrint.jsx` | `stock_exports` |
| Xuất Excel chốt ca tháng | `modules/cash/exports.js` | `modules/cash/CashExports.jsx` | `cash_exports` |
| Khung & ảnh mẫu, checklist | `modules/manage/slot-groups.js`, `slots.js`, `shifts.js`, `checklists.js` | `modules/manage/ManageSlots.jsx`, `slots/*` | `slots`, `slot_items`, `slot_checklist` |
| Nhân viên, chi nhánh | `modules/manage/users.js`, `branches.js` | `modules/manage/ManageStaff.jsx`, `Branches.jsx` | `users`, `branches` |
| Chuông thông báo | `modules/notifications/service.js`, `events.js` | `core/Bell.jsx` | `notifications`, `notification_seen` |
| Kết nối Zalo, gửi tin | `modules/zalo/client.js`, `notify.js`, `messages.js` | `modules/zalo/ZaloPage.jsx` | `zalo_logs` |
| Trợ lý AI (app + Zalo) | `modules/assistant/service.js`, `ai.js`, `context.js`, `zalo-bot.js` | `modules/assistant/ChatBox.jsx`, `AiPage.jsx` | `ai_chats`, `ai_knowledge` |

## 4. Giám khảo hỏi → mở file nào

| Câu hỏi | Mở file |
|---|---|
| Dữ liệu lưu ở đâu, có những bảng nào? | `server/src/core/db.js` (tạo bảng ở đầu file, hàm `q` và `tx` ở cuối) |
| Đăng nhập, phân quyền làm thế nào? | `server/src/core/auth.js` – `auth`, `requireManager`, `requireAdmin`, `canAccessBranch` |
| Nhân viên chỉ thấy chi nhánh mình ở đâu? | `canAccessBranch` trong `core/auth.js`; ví dụ `modules/cash/routes.js` – hàm lọc chi nhánh ở đầu file (quản trị chọn được chi nhánh, người khác luôn bị lọc theo chi nhánh của mình) |
| AI so ảnh với ảnh mẫu thế nào? | `server/src/modules/reports/ai.js` – hàm `comparePhotos` |
| Làm sao biết ảnh nộp ngoài giờ / trùng ảnh cũ? | `server/src/modules/reports/checks.js` – `computeFlags`; mã băm ảnh ở `core/images.js` |
| AI hết lượt / mất mạng thì sao? | `modules/reports/checks.js` – `enqueueAi`, `resumePendingAi` (chạy lại khi khởi động); quản lý vẫn duyệt tay |
| Kiểm tra lệch két tính ở đâu? | `server/src/modules/cash/service.js` – `expectedCash`; lỗi ở `modules/cash/checks.js` – `checkClosing` |
| Phát hiện gõ dư / thiếu số 0? | `modules/cash/checks.js` – so với trung bình 7 ca (`recentAverages`) |
| Sổ tồn tự tính xuất, bắt lỗi ở đâu? | `modules/stock/service.js` – `calcExport`; `modules/stock/checks.js` – `checkSheet` |
| Tồn đầu lấy từ hôm trước ở đâu? | `modules/stock/checks.js` – `previousClosing` |
| Mỗi ngày tự tạo ca / phiên lúc nào? | `server/src/core/scheduler.js` (mỗi phút) → `modules/reports/sessions.js` – `ensureSessionsForDate` |
| Giờ mở, hạn gửi của từng ca? | `modules/reports/sessions.js` – `sessionTimes`; thu ngân: `modules/cash/shifts.js`; sổ tồn: `modules/stock/service.js` – `sheetTimes` |
| Tin Zalo gửi từ đâu? | `modules/zalo/notify.js` (`zaloTick`, `notifyCash`, `notifyStock`); kết nối Zalo: `modules/zalo/client.js` |
| Thông báo chuông tạo ở đâu? | `modules/notifications/events.js` và `service.js` – hàm `notify` |
| Trợ lý AI trả lời dựa vào gì? | `modules/assistant/context.js` (dữ liệu ca của người hỏi) + `ai_knowledge` (quản lý soạn) → `modules/assistant/ai.js` |
| Bot Zalo chỉ trả lời người đã liên kết? | `modules/assistant/zalo-bot.js` – `handleZaloMessage` |
| Xuất Excel tháng làm thế nào? | Sổ tồn: `modules/stock/exports.js` – `buildMonthWorkbook`, `exportMonth`; chốt ca: `modules/cash/exports.js` – `buildCashWorkbook`, `exportCashMonth`; cả hai tự chạy 6h30 sáng ngày 1 (scheduler) |
| Ảnh cũ có bị xóa không? | `core/scheduler.js` – `cleanupOldPhotos` (giữ 48 giờ, đổi ở `core/config.js`) |
| Test ở đâu, chạy thế nào? | `server/src/modules/*/*.test.js`, công cụ test chung `core/testing.js`; chạy `cd server; npm test` |
| Giao diện chia trang ở đâu? | `web/src/core/App.jsx` (định tuyến), `web/src/core/Layout.jsx` (menu theo vai trò) |
| Triển khai lên máy chủ? | `DEPLOY.md`, thư mục `deploy/` (systemd, Caddy HTTPS, sao lưu, cập nhật) |

## 5. Danh sách API

Gắn vào app ở `server/src/core/app.js`.

| Tiền tố | File | Việc chính |
|---|---|---|
| `/api/auth` | `modules/auth/routes.js` | `POST /login`, `GET/PUT /me`, `POST /pin` |
| `/api/sessions` | `modules/reports/routes.js` | danh sách phiên, `GET /:code`, nộp ảnh `POST /:code/items/:itemId/photo`, `PUT /:code/checklist`, `POST /:code/submit` |
| `/api/reviews` | `modules/reports/reviews.routes.js` | hàng chờ duyệt, `POST /:id` (Đạt / Không đạt) |
| `/api/cash` | `modules/cash/routes.js` | danh sách ca, `/month`, `/history`, `/exports` (Excel), `GET/PUT /:code`, `/check`, `/submit`, `/confirm`, xin sửa |
| `/api/stock` | `modules/stock/routes.js` | danh mục món, phiếu theo ngày, gửi / xác nhận / xin sửa, `/exports` (Excel) |
| `/api/notifications` | `modules/notifications/routes.js` | chuông: danh sách, đã xem, xóa |
| `/api/assistant` | `modules/assistant/routes.js` | hỏi AI, lịch sử, kiến thức, câu hỏi chuyển quản lý, liên kết Zalo |
| `/api/zalo` | `modules/zalo/routes.js` | đăng nhập QR, chọn nhóm, gửi thử, gửi tin phiên |
| `/api/...` | `modules/manage/*.js` | `/branches`, `/users`, `/slot-groups`, `/slots`, `/items`, `/dry-items`, `/checklist-templates` |

## 6. Các bảng dữ liệu (SQLite)

Tạo trong `server/src/core/db.js`.

| Nhóm | Bảng | Lưu gì |
|---|---|---|
| Tổ chức | `branches`, `users` | chi nhánh; nhân viên (vai trò, mật khẩu đã mã hóa, Zalo) |
| Báo cáo ảnh | `slots`, `slot_items`, `slot_checklist` | khung báo cáo, hạng mục ảnh + ảnh mẫu, checklist |
| | `sessions`, `submissions`, `submission_photos` | phiên mỗi ngày, lần nộp, từng ảnh + kết quả AI |
| Thu ngân | `cash_shifts`, `cash_closings`, `cash_closing_stock`, `dry_items`, `cash_edit_requests`, `cash_exports` | 4 ca/ngày, số tiền chốt ca, đồ khô từng ca, danh mục đồ khô, đơn xin sửa, file Excel tháng |
| Sổ tồn | `stock_items`, `stock_sheets`, `stock_lines`, `stock_changes`, `stock_edit_requests`, `stock_exports` | danh mục món, phiếu mỗi ngày, số từng món, lịch sử sửa, đơn xin sửa, file Excel tháng |
| Thông báo | `notifications`, `notification_seen`, `zalo_logs` | chuông, ai đã xem, tin Zalo đã gửi |
| Trợ lý AI | `ai_chats`, `ai_knowledge` | hỏi đáp, kiến thức quản lý soạn |
| Khác | `meta` | cài đặt nhỏ (bật bot Zalo…) |

## 7. Xem dữ liệu SQLite

Toàn bộ dữ liệu nằm trong **1 file**: `server/data/app.db` (trên máy chủ: `/opt/shiftreport/server/data/app.db`).

### Trong code
- Mở file: `server/src/core/db.js` dòng đầu – `new DatabaseSync(DB_FILE)` (SQLite có sẵn trong Node, không cần cài thêm).
- Mọi chỗ đọc / ghi dùng 3 hàm `q.get`, `q.all`, `q.run`, ví dụ trong `modules/cash/service.js`:
  ```js
  q.get('SELECT * FROM cash_closings WHERE shift_id = ?', s.id);
  ```

### Trên máy (dữ liệu chạy thử)
- Lệnh có sẵn, **chỉ đọc**, tự che mật khẩu:
  ```powershell
  cd server; npm run db                          # danh sách bảng + số dòng
  cd server; npm run db -- cash_closings          # 20 dòng mới nhất của 1 bảng
  cd server; npm run db -- "SELECT date, status FROM stock_sheets ORDER BY date DESC LIMIT 5"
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
