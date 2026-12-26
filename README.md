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
  seed.js, db-view.js   dữ liệu mẫu, xem SQLite
  core/                 config, db (SQLite), time (giờ VN), auth, images, scheduler,
                        app.js (tạo Express app), demo-data.js, testing.js (hỗ trợ test)
  modules/
    auth/               đăng nhập, tài khoản
    reports/            phiên báo cáo ảnh, nộp ảnh, AI chấm, cờ cảnh báo, duyệt
    manage/             chi nhánh, nhân viên, khung & ảnh mẫu, checklist
    notifications/      chuông thông báo
    zalo/               đăng nhập Zalo, soạn tin, gửi tin theo giờ
    stock/              Sổ tồn kho: nguyên liệu, nhập / hủy / kiểm kê, món và công thức
    daily/              Sổ bánh, Sổ tủ lạnh: nhân viên ghi số mỗi ngày, quản lý xem và sửa
    hours/              chấm công, mức lương, trả lương
    money/              thu chi, 4 quỹ, công nợ, lãi lỗ, nhắc nhở
web/src/
  main.jsx
  core/                 App (đăng nhập, định tuyến), Layout (menu), api.js, Bell, Icon, styles.css
  modules/              auth/  reports/  daily/  stock/  hours/  money/  manage/  zalo/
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

- Mỗi chi nhánh tự đặt **ca làm** ở trang Khung & ảnh mẫu → **Chỉnh ca**: có mấy ca, giờ vào ca / tan ca, giờ chụp đầu ca, giữa ca, cuối ca. Mặc định 4 ca: 00h-06h, 06h-12h, 12h-18h, 18h-24h. Mọi khung ảnh đều theo ca này.
- **Hai giao diện** tự chọn theo vai trò khi đăng nhập. Nhân viên: Chụp báo cáo, Sổ bánh, Sổ tủ lạnh, Tôi (điện thoại có thanh dưới cùng). Tổng quan của quản trị là lãi lỗ (1 chi nhánh hoặc cộng mọi chi nhánh), của quản lý là báo cáo ảnh hôm nay. Quản trị và quản lý: menu trái chia nhóm Tài chính (chỉ quản trị), Kho và món, Nhân sự, Cài đặt (điện thoại mở bằng nút 3 gạch, không có thanh dưới). Trang tiền và kho có nút dấu cộng góc dưới bên phải để thêm nhanh giao dịch. Menu khai báo ở `web/src/core/shell/nav.js`.
- **Sổ bánh**: ca sáng ghi số lấy ra, ca tối ghi lấy thêm, cuối ca tối ghi còn lại rồi chốt sổ. Đã hết = lấy ra - còn lại. Chốt rồi hoặc sang ngày khác thì chỉ quản lý sửa được. Thêm sẵn 12 loại bánh kèm ảnh: `npm run menu-banh -- --chi-nhanh "Tên"` (trong `server`).
- **Sổ tủ lạnh**: quản lý lập danh sách món, nhân viên ghi số lượng mỗi ngày. Hai sổ này đứng riêng, không trừ kho và không vào lãi lỗ.
- **Sổ tồn kho**: nhân viên không vào được. Quản lý nhập hàng, hủy hàng, kiểm kê, ghi món và công thức. Giá vốn là bình quân gia quyền, luôn tính lại từ bảng `ingredient_moves`.
- **Chấm công**: quản lý ghi giờ của chi nhánh mình, không thấy tiền lương. Quản trị đặt mức lương, trả lương. Giờ tăng ca tính 150%.
- **Tài chính** (chỉ quản trị): lãi = doanh thu + thu khác - giá vốn - chi phí - hao hụt - lương theo giờ công. Tiền nhập hàng, trả lương và chuyển quỹ chỉ đổi số dư quỹ, không trừ thẳng vào lãi (riêng phí chuyển tính là chi phí). Số dư quỹ luôn tính từ bảng `money_entries`.
- **Làm lại số tiền từ đầu** (bỏ số thử, ghi số thật): `npm run lam-lai-tien -- --chi-nhanh "Tên"` (trong `server`) để xem trước, thêm `--dong-y` để xóa. Lệnh tự sao lưu, xóa thu chi, công nợ, lịch sử kho và đưa 4 quỹ về 0; giữ bánh, ảnh, món, nguyên liệu, số đang tồn. Thêm `--ca-gio-cong` để xóa cả giờ công.
- Sổ tồn bar, sổ tồn quầy và chốt ca thu ngân đã bỏ (12/2026).
- **Chuông thông báo** (góc trên phải): nhân viên chỉ thấy việc của vai trò mình (khung đang mở, kết quả báo cáo của mình); quản lý thấy báo cáo vừa nộp, khung bị quên.
- Mật khẩu = 4 số cuối số điện thoại. Quản lý có thể đặt lại mật khẩu về mặc định.
- Quản lý xem được toàn bộ nhân viên mọi chi nhánh (kèm thống kê báo cáo 30 ngày), nhưng chỉ sửa được nhân viên chi nhánh mình.

- Phiên báo cáo được tạo tự động mỗi ngày từ các khung báo cáo, theo giờ Việt Nam.
- Trạng thái phiên: **Đang mở** (đến hạn) → **Đang trễ** (đến hết thời gian nhận trễ) → **Hết giờ**.
- Ảnh mẫu thuộc tài khoản quản lý đã đăng và không bao giờ bị tự xóa.
- Ảnh nhân viên nộp **tự xóa sau 48 giờ** (`PHOTO_RETENTION_HOURS`, dọn mỗi giờ). Điểm AI, cảnh báo, kết quả duyệt vẫn được giữ.
- **Khung ảnh vệ sinh** (pha chế, phục vụ, thu ngân): quản lý nhập tên + vai trò, chọn khung xuất hiện **đầu ca / giữa ca / cuối ca** → hệ thống tự tạo khung cho mọi ca của chi nhánh, ngày nào cũng có. Mỗi khung nhận ảnh 15 phút rồi khóa, vd ca 18h–24h: đầu ca 18h00–18h15, giữa ca 21h00–21h15, cuối ca 23h45–24h00. AI đọc giờ in trên ảnh để kiểm tra.
- Các khung trong một nhóm **dùng chung hạng mục và ảnh mẫu**: nhập 1 lần là áp dụng cho cả nhóm.
- AI chỉ so ảnh nộp với ảnh mẫu (không đọc giờ trên ảnh mẫu). **Đạt** khi giống mẫu từ 40% (`AI_PASS_SCORE`), đúng khu vực và giờ in trên ảnh nằm trong giờ nhận (chụp trễ trong 15 phút vẫn đạt, chỉ bị đánh dấu).
- Cảnh báo tự động: ảnh trùng file đã nộp, không có dấu Timemark, ngày hoặc giờ trên ảnh không khớp khung, mã ảnh Timemark đã dùng, chụp sai khu vực.

## Lộ trình

1. ✅ Lõi: tài khoản, khung báo cáo, ảnh mẫu, nộp ảnh, AI chấm, duyệt, checklist
2. ✅ Zalo (zca-js): đăng nhập bằng QR, gửi tin kèm QR và link vào nhóm chi nhánh đúng giờ
3. ✅ Chuông thông báo
4. ✅ Nhiều chi nhánh, ca làm riêng từng chi nhánh, chạy thật tại https://hethongquantri.id.vn
5. ✅ Sổ tồn kho, chấm công, tài chính, sổ bánh, sổ tủ lạnh
6. Bảng điểm chi nhánh
