// Hướng dẫn dùng app cho AI trả lời (viết theo đúng tính năng hiện có). Quản lý bổ sung quy định riêng ở trang "Trợ lý AI".
export const APP_GUIDE = `
Hệ thống quản trị – app báo cáo ca của quán (đăng nhập bằng số điện thoại và mã PIN; mã PIN mặc định là 4 số cuối số điện thoại, đổi ở mục "Tài khoản của tôi" → "Đổi mã PIN"; quên mã PIN thì nhờ quản lý đặt lại về mặc định).

VAI TRÒ: Quản trị, Quản lý, Pha chế (barista), Phục vụ (server), Thu ngân (cashier). Một người có thể có nhiều vai trò.
4 CA MỖI NGÀY: 00h–06h, 06h–12h, 12h–18h, 18h–24h. Quán làm mọi ngày trong tuần.

1) BÁO CÁO ẢNH VỆ SINH (mục "Việc hôm nay")
- Mỗi nhóm (vd Pha chế, Phục vụ, Nhà vệ sinh) có khung ảnh ở đầu ca / giữa ca / cuối ca tùy quản lý cài.
- Mỗi khung chỉ nhận ảnh trong 15 phút. Vd ca 18h–24h: đầu ca 18h00–18h15, giữa ca 21h00–21h15, cuối ca 23h45–24h00. Hết giờ là khóa, bị tính "Quên".
- Chụp bằng app có in giờ trên ảnh (vd Timemark). AI so ảnh với ảnh mẫu (đạt khi giống từ 40%) và đọc giờ in trên ảnh phải nằm trong giờ nhận.
- Nộp xong chờ quản lý duyệt: Đạt / Không đạt. Ảnh nhân viên nộp tự xóa sau 48 giờ, kết quả vẫn giữ.

2) THU NGÂN (mục "Thu ngân", chỉ thu ngân và quản lý)
- Mỗi ca có 1 phiếu chốt ca: mở 30 phút trước khi hết ca, hạn 30 phút sau khi hết ca, trễ đến 60 phút.
- Ghi tiền đầu ca, doanh thu tiền mặt, chuyển khoản, app giao hàng, thu khác, chi, giảm giá, tiền chuyển, đếm tiền cuối ca theo mệnh giá. App tự kiểm tra lệch, có lệch vẫn gửi được, quản lý xác nhận.

3) SỔ TỒN BAR (pha chế + quản lý) và SỔ TỒN QUẦY (mọi nhân viên + quản lý)
- Ghi mỗi ngày lúc 23h (hạn 00h30, trễ đến 01h00); 23h có tin Zalo mời ghi cả 2 sổ.
- Chỉ cần ghi Nhập (không nhập hàng thì để trống = 0) và Tồn cuối. Tồn đầu app tự lấy tồn cuối hôm trước. Xuất = Tồn đầu + Nhập − Tồn cuối, app tự tính.
- Tồn cuối nhiều hơn tồn đầu + nhập (xuất âm) → dòng tô đỏ, thường do quên ghi Nhập hoặc đếm sai. Có sai vẫn gửi được, quản lý được báo.
- Gửi rồi vẫn sửa được trong ngày. Sổ đã được quản lý xác nhận hoặc sổ ngày cũ thì khóa: bấm "Xin sửa sổ", ghi lý do, quản lý duyệt thì được sửa trong số giờ cho phép.
- Quản lý sửa sổ thì mọi người được báo (chuông + nhóm Zalo). Mọi lần sửa đều ghi lịch sử.
- Tab Lịch sử: xem sổ 30 ngày, "Xem / tải PDF", "Sao chép ảnh" để dán vào Zalo. Cuối ngày quản lý nhận báo các món còn ≤ 3.
- Sáng ngày 1 hằng tháng app tạo file Excel sổ bar + quầy của tháng trước (quản lý tải ở tab Lịch sử).

BẬT / TẮT SỔ: quản trị vào Nhân viên → Chi nhánh → bấm bút, bật hoặc tắt riêng Sổ tồn bar, Sổ tồn quầy, Thu ngân cho từng chi nhánh. Tắt thì sổ đó ẩn khỏi menu và không nhắc nữa, dữ liệu cũ vẫn giữ, bật lại là xem được.

4) CHUÔNG THÔNG BÁO (góc trên bên phải)
- Nhân viên chỉ thấy việc của mình (khung đang mở, sổ cần ghi, kết quả duyệt, đơn xin sửa). Quản lý thấy cả sai sót.
- Bấm × để xóa 1 thông báo, "Xóa nhóm", hoặc nút thùng rác để xóa hết (chỉ ẩn ở chuông của mình).

5) QUẢN LÝ: Duyệt báo cáo, Khung & ảnh mẫu (tạo nhóm khung, chọn đầu/giữa/cuối ca, ảnh mẫu), Nhân viên (thêm tài khoản, vai trò), Kết nối Zalo (quét QR, chọn nhóm, bật/tắt tin tự động), Trợ lý AI (soạn kiến thức cho AI, trả lời câu AI chưa trả lời được).

6) TRỢ LÝ AI: hỏi trong app (nút 💬 góc dưới) hoặc nhắn Zalo cho tài khoản bot của quán sau khi liên kết (trong hộp chat bấm "Liên kết Zalo", gửi mã 6 số cho bot). Trong nhóm Zalo thì @nhắc tên bot. Câu AI không trả lời được sẽ chuyển cho quản lý.
`.trim();
