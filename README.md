# Hệ thống quản trị – báo cáo ca (ShiftReport)

Website giám sát báo cáo ca của pha chế, phục vụ và thu ngân. Nhân viên nộp ảnh (đã chụp bằng app Timemark), AI so ảnh nộp với **ảnh mẫu của quản lý** và đọc dấu thời gian trên ảnh, rồi quản lý duyệt.

- `server/`: Node.js + Express + SQLite có sẵn trong Node (`node:sqlite`), sharp, Gemini, node-cron
- `web/`: React + Vite

## Chạy trên máy

```powershell
cd server; npm install; copy .env.example .env; npm run seed; npm run dev
```

```powershell
cd web; npm install; npm run dev
```

Mở http://localhost:5173. Điện thoại dùng chung wifi có thể mở `http://<IP máy tính>:5173`.

### Tài khoản thử (tạo bởi `npm run seed`, mật khẩu = 4 số cuối SĐT, vd 0900000001 → 0001)

| SĐT | Vai trò |
|---|---|
| 0900000000 | Quản trị (mọi chi nhánh) |
| 0900000001 | Quản lý Moonlight |
| 0900000002 | Pha chế |
| 0900000003 | Phục vụ |
| 0900000004 | Thu ngân + Phục vụ |

`npm run seed:reset` xóa sạch dữ liệu và ảnh rồi tạo lại từ đầu.

### Bật AI so ảnh

Lấy khóa miễn phí tại https://aistudio.google.com/apikey, điền vào `GEMINI_API_KEY` trong `server/.env`, rồi khởi động lại server.
Nếu không có khóa, hệ thống vẫn chạy bình thường và quản lý duyệt tay.

## Cấu trúc code

Xem **[docs/BAN_DO_CODE.md](docs/BAN_DO_CODE.md)**: chức năng nào nằm ở file nào, danh sách API, các bảng dữ liệu, cách xem dữ liệu SQLite, và bảng "giám khảo hỏi → mở file nào".

Code chia theo **module nghiệp vụ**: mỗi thư mục chứa đủ route, xử lý, test và giao diện của một việc. Phần dùng chung nằm trong `core/`.

```
server/src/
  index.js              mở cổng + bật lịch chạy tự động
  seed.js, seed-history.js, db-view.js   dữ liệu mẫu, dữ liệu lịch sử, xem SQLite
  core/                 config, db (SQLite), time (giờ VN), auth, images, scheduler,
                        app.js (tạo Express app), demo-data.js, testing.js (hỗ trợ test)
  modules/
    auth/               đăng nhập, tài khoản
    reports/            phiên báo cáo ảnh, nộp ảnh, AI chấm, cờ cảnh báo, duyệt
    cash/               chốt ca thu ngân + sổ đồ khô
    stock/              sổ tồn bar / quầy, xuất Excel tháng
    manage/             chi nhánh, nhân viên, khung & ảnh mẫu, checklist, đồ khô
    notifications/      chuông thông báo
    zalo/               đăng nhập Zalo, soạn tin, gửi tin theo giờ
    assistant/          trợ lý AI hỏi đáp (app + Zalo)
web/src/
  main.jsx
  core/                 App (đăng nhập, định tuyến), Layout (menu), api.js, Bell, Icon, styles.css
  modules/              auth/  reports/  cash/  stock/  manage/  zalo/  assistant/
```

## Test

```powershell
cd server; npm.cmd test
```

- Mỗi file test tự tạo **CSDL tạm** với dữ liệu mẫu và server ở cổng ngẫu nhiên (`core/testing.js`). Dữ liệu thật trong `server/data` không bị đụng tới.
- `npm run test:watch`: tự chạy lại test khi sửa code.
- Giao diện: `cd web; npm run build` để kiểm tra không lỗi.

**Trong VS Code** (mở thư mục `ShiftReport`):
- **Ctrl+Shift+B**: chạy API + Web.
- **Ctrl+Shift+P → "Tasks: Run Test Task"**: chạy tất cả test. Menu **Terminal → Run Task…** còn có "Test: file đang mở", "Test: tự chạy lại khi sửa code", "Kiểm tra build giao diện".
- **Debug** (Ctrl+Shift+D, rồi F5): "Debug API server", "Debug test: file đang mở", "Debug test: tất cả". Bấm vào lề trái số dòng để đặt điểm dừng.

## Trợ lý AI hỏi đáp

- Nút 💬 góc dưới phải (mọi người): hỏi về ca làm, báo cáo ảnh, sổ tồn, chốt ca… AI dùng Gemini (`GEMINI_API_KEY`) và chỉ trả lời theo hướng dẫn app, **Kiến thức cho AI** và dữ liệu thật mà người hỏi được xem. Tối đa 30 câu/người/giờ.
- Câu AI không trả lời được → chuông của quản lý (Hỏi đáp) → trang **Trợ lý AI**: trả lời (vào hộp chat của nhân viên, và Zalo nếu hỏi qua Zalo), tích "lưu vào kiến thức" để lần sau AI tự trả lời. Không có khóa Gemini thì app tìm theo từ khóa trong kiến thức.
- **AI trả lời trên Zalo 24/7** (quản trị bật ở trang Trợ lý AI, mặc định tắt): nhân viên bấm "Liên kết Zalo" trong hộp chat, nhắn mã 6 số cho tài khoản bot; sau đó nhắn riêng cho bot, hoặc @nhắc bot trong nhóm. Lưu ý: đây là tài khoản cá nhân (không chính thức), trả lời tự động nhiều có thể bị Zalo hạn chế; mở Zalo Web bằng tài khoản bot sẽ ngắt phần nghe tin nhắn.

## Kết nối Zalo (giai đoạn 2)

1. Chuẩn bị **một tài khoản Zalo riêng cho bot** (SIM riêng) và thêm tài khoản đó vào nhóm Zalo của từng chi nhánh.
2. Đăng nhập web bằng tài khoản **Quản trị** → menu **Kết nối Zalo** → **Lấy mã QR đăng nhập** → quét bằng app Zalo của tài khoản bot và xác nhận.
3. Mỗi chi nhánh: chọn nhóm nhận thông báo → **Lưu** → **Gửi tin thử**.
4. **Đặt `PUBLIC_URL`** trong `server/.env` thành địa chỉ mà điện thoại nhân viên mở được. `localhost` chỉ mở được trên chính máy tính này. Dùng `http://<IP máy tính>:5173` nếu cùng wifi, hoặc tên miền khi đã lên server.

Hệ thống tự gửi vào nhóm:
- **Đến giờ mở khung:** tin nhắn + ảnh QR dẫn tới form (giống mẫu cũ).
- **Quá hạn chưa có báo cáo:** tin nhắc.
- **Hết giờ nhận mà vẫn không có báo cáo:** tin báo bỏ lỡ.
- **Quản lý duyệt xong:** tin Đạt / Không đạt kèm lý do và link gửi lại.

Từng loại tin bật/tắt được theo chi nhánh. Trang báo cáo có nút **Xem trước** và **Gửi lại vào nhóm**. Phiên đăng nhập Zalo lưu ở `server/data/zalo-session.json`; file này chứa cookie, **không chia sẻ**.

## Quy tắc

- Pha chế và phục vụ làm 4 ca: 00h-06h, 06h-12h, 12h-18h, 18h-24h. Mỗi ca có khung **đầu ca** và **cuối ca**: mở trước 15 phút, hạn đúng giờ đầu/cuối ca, nhận trễ thêm 30 phút (vd đầu ca 06h: 05:45 → hạn 06:00 → nhận đến 06:30). Trang "Khung & ảnh mẫu" có nút tạo nhanh 8 khung theo ca cho chi nhánh mới.
- Thu ngân cũng có 8 khung ảnh đầu/cuối ca như trên.
- **Chốt ca thu ngân** là mục riêng **Thu ngân** ở menu chung (không nằm trong báo cáo ảnh). Mỗi ca có 1 lần chốt, mở cùng giờ khung "Thu ngân cuối ca":
- **Sổ tồn bar** (pha chế) và **Sổ tồn quầy** (thu ngân): mỗi ngày 1 phiếu, nhập 23h00 – hạn 00h30 (trễ đến 01h00). Tồn đầu tự lấy tồn cuối hôm trước. Hệ thống bắt sai: tồn đầu ≠ tồn cuối hôm trước, tồn cuối ≠ đầu + nhập − xuất, bỏ trống, xuất bất thường. Có sai vẫn gửi được; quản lý nhận thông báo, AI tóm tắt nguyên nhân. Quản lý sửa danh mục món ở tab "Danh mục món".
- **Chuông thông báo** (góc trên phải): nhân viên chỉ thấy việc của vai trò mình (khung đang mở, mời nhập sổ, kết quả báo cáo của mình, yêu cầu sửa); quản lý thấy báo cáo vừa nộp, sai sót sổ tồn, chốt ca lệch, khung bị quên.
  - Tiền: đầu ca, tiền mặt bán, chuyển khoản, app giao hàng, thu khác, chi, giảm giá, nộp/rút, két cuối ca (đếm thực tế).
  - Tiền đầu ca và tồn đầu đồ khô tự lấy từ lần chốt ca trước; nhân viên không sửa được, quản lý sửa được.
  - Két dự kiến = đầu ca + tiền mặt bán + thu khác − chi − nộp/rút. Lệch với tiền đếm thực tế thì báo đỏ.
  - Sổ đồ khô: tồn đầu, nhập trong ca, thực tế, tự tính số đã bán.
  - Thu ngân bấm **Gửi chốt ca** → kế toán/quản lý **Xác nhận** (đồ khô Khớp/Không khớp) hoặc **Trả lại** cho thu ngân sửa.
  - Quản lý có tab **Lịch sử**; danh mục đồ khô sửa ở trang "Khung & ảnh mẫu".
- Mật khẩu = 4 số cuối số điện thoại. Quản lý có thể đặt lại mật khẩu về mặc định.
- Quản lý xem được toàn bộ nhân viên mọi chi nhánh (kèm thống kê báo cáo 30 ngày), nhưng chỉ sửa được nhân viên chi nhánh mình.

- Phiên báo cáo được tạo tự động mỗi ngày từ các khung báo cáo, theo giờ Việt Nam.
- Trạng thái phiên: **Đang mở** (đến hạn) → **Đang trễ** (đến hết thời gian nhận trễ) → **Hết giờ**.
- Ảnh mẫu thuộc tài khoản quản lý đã đăng và không bao giờ bị tự xóa.
- **Chốt ca thu ngân** nhập theo 4 bước (két đầu ca → doanh thu → thu/chi → đếm két, có đếm theo mệnh giá) + sổ đồ khô dạng thẻ. Hệ thống tự kiểm tra lỗi khi gõ (két lệch, đồ khô thực tế nhiều hơn tồn + nhập, số lẻ dưới 1.000đ, giảm giá thiếu số bill/số tiền, chi không ghi lý do, số gấp ≥5 lần trung bình 7 ca). Phiếu lệch phải ghi lý do mới gửi được; khi gửi, AI Gemini viết phần "Vì sao lệch", quản lý thấy số đỏ trên menu Thu ngân và (nếu bật) nhận tin ở nhóm Zalo. Quản lý "Yêu cầu sửa" kèm lý do + hạn (1–24 giờ) – thu ngân sửa được tới hạn dù đã hết giờ ca.
- Ảnh nhân viên nộp **tự xóa sau 48 giờ** (`PHOTO_RETENTION_HOURS`, dọn mỗi giờ). Điểm AI, cảnh báo, kết quả duyệt và dữ liệu chốt ca thu ngân vẫn được giữ.
- **Khung ảnh vệ sinh** (pha chế, phục vụ, thu ngân): quản lý nhập tên + vai trò, chọn khung xuất hiện **đầu ca / giữa ca / cuối ca** → hệ thống tự tạo khung cho 4 ca 00h–06h, 06h–12h, 12h–18h, 18h–24h, ngày nào cũng có. Mỗi khung nhận ảnh 15 phút rồi khóa, vd ca 18h–24h: đầu ca 18h00–18h15, giữa ca 21h00–21h15, cuối ca 23h45–24h00. AI đọc giờ in trên ảnh để kiểm tra.
- Các khung trong một nhóm **dùng chung hạng mục và ảnh mẫu**: nhập 1 lần là áp dụng cho cả nhóm.
- **Chốt ca thu ngân** là mục riêng, không gắn với khung ảnh: 4 ca chốt mỗi ngày, mở 30 phút trước hết ca, hạn gửi 30 phút sau hết ca, trễ thêm 30 phút vẫn gửi được. Sổ đồ khô quản lý ở Thu ngân → Sổ đồ khô.
- AI chỉ so ảnh nộp với ảnh mẫu (không đọc giờ trên ảnh mẫu). **Đạt** khi giống mẫu từ 40% (`AI_PASS_SCORE`), đúng khu vực và giờ in trên ảnh nằm trong giờ nhận (chụp trễ trong 15 phút vẫn đạt, chỉ bị đánh dấu).
- Cảnh báo tự động: ảnh trùng file đã nộp, không có dấu Timemark, ngày hoặc giờ trên ảnh không khớp khung, mã ảnh Timemark đã dùng, chụp sai khu vực.

## Lộ trình

1. ✅ Lõi: tài khoản, khung báo cáo, ảnh mẫu, nộp ảnh, AI chấm, duyệt, checklist
2. ✅ Zalo (zca-js): đăng nhập bằng QR, gửi tin kèm QR và link vào nhóm chi nhánh đúng giờ
3. ✅ Thu ngân (chốt ca + sổ đồ khô), sổ tồn bar / quầy, xuất Excel tháng, chuông thông báo
4. ✅ Trợ lý AI hỏi đáp (app + Zalo), nhiều chi nhánh, chạy thật tại https://hethongquantri.id.vn
5. Bảng điểm chi nhánh, thống kê doanh thu theo tháng
