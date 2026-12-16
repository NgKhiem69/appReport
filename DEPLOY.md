# Đưa ShiftReport lên mạng (VPS + tên miền)

App chạy trên **1 máy chủ ảo (VPS)**: một chương trình Node vừa phục vụ trang web vừa chạy API.
Dữ liệu nằm trong một file SQLite, được sao lưu mỗi đêm. Caddy lo HTTPS.

```
Điện thoại nhân viên ──https──▶ Caddy (VPS) ──▶ Node :4000 ──▶ data/app.db + ảnh
                                                       └──▶ Gemini AI, Zalo
```

## Bước 1. Mua VPS

| Cấu hình tối thiểu | Ghi chú |
|---|---|
| 1 vCPU, **2 GB RAM**, 25 GB SSD | Đủ cho vài chi nhánh. Cần 2 GB để build giao diện và xử lý ảnh. |
| Ubuntu **24.04** (hoặc 22.04) | Script cài đặt viết cho Ubuntu |
| Đặt máy chủ **ở Việt Nam** | Nên vậy: Zalo ít nghi ngờ đăng nhập lạ hơn, và mạng nhanh cho nhân viên |

Gợi ý nhà cung cấp VPS Việt Nam: AZDIGI, Vietnix, BizFly Cloud, Viettel IDC (khoảng 100–250 nghìn/tháng, xem giá trên trang của họ).
Nếu chọn VPS nước ngoài (Vultr, DigitalOcean) thì đặt máy chủ ở Singapore.

Sau khi mua bạn sẽ nhận: **địa chỉ IP** và **mật khẩu root** (hoặc khóa SSH).

## Bước 2. Mua tên miền và trỏ về VPS

- `.com`: mua nhanh, không cần giấy tờ (vd Namecheap, Cloudflare, hoặc nhà đăng ký VN).
- `.vn`: uy tín ở VN, nhưng phải khai CCCD hoặc giấy phép kinh doanh.
- Có thể dùng tên miền con, vd `baocao.moonlightchill.vn`, nếu quán đã có tên miền.

Vào trang quản lý DNS của tên miền và tạo **bản ghi A**:

| Loại | Tên | Giá trị |
|---|---|---|
| A | `@` (hoặc `baocao` nếu dùng tên miền con) | IP của VPS |
| A | `www` (không bắt buộc, chỉ khi dùng tên miền chính `@`) | IP của VPS |

Có bản ghi `www` thì `setup.sh` tự cấp HTTPS cho `www.tên-miền` và chuyển về tên miền chính. Tạo `www` sau cũng được: chạy lại `setup.sh` (an toàn, không mất dữ liệu).

Đợi 5–30 phút cho DNS cập nhật. Kiểm tra trên máy tính: `nslookup tên-miền-của-bạn` phải ra đúng IP VPS.

## Bước 3. Cài app (1 lệnh)

Mở PowerShell trên máy tính, đăng nhập VPS:

```powershell
ssh root@IP_CUA_VPS
```

Trên VPS, chạy (thay tên miền của bạn):

```bash
curl -fsSL https://raw.githubusercontent.com/NgKhiem69/appReport/main/deploy/setup.sh -o setup.sh
bash setup.sh baocao.tenquan.vn https://github.com/NgKhiem69/appReport.git
```

> Nếu kho GitHub để **riêng tư (private)**: lệnh `curl` ở trên không tải được. Hãy dùng link có token:
> `https://<TOKEN>@github.com/NgKhiem69/appReport.git` (tạo token "Fine-grained", chỉ quyền đọc kho này),
> hoặc tạm chép thư mục `deploy/` lên VPS bằng `scp`.

Script tự làm hết: cài Node 24, Caddy (HTTPS), tường lửa, tải mã nguồn về `/opt/shiftreport`, tạo `server/.env`,
build giao diện, chạy app như dịch vụ (tự bật lại khi máy khởi động), sao lưu lúc 3h00 mỗi đêm.

Sau đó điền khóa Gemini:

```bash
nano /opt/shiftreport/server/.env      # dán GEMINI_API_KEY=...
systemctl restart shiftreport
```

Mở `https://tên-miền-của-bạn`. Đăng nhập lần đầu bằng tài khoản quản trị.

## Bước 4 (tuỳ chọn). Chuyển dữ liệu từ máy tính lên

Muốn giữ dữ liệu đang có (nhân viên, khung, ảnh mẫu, sổ tồn) thì làm trước khi nhân viên dùng thật.
Trên máy tính (PowerShell, tắt server trên máy tính trước):

```powershell
scp -r D:\AppInterYung\ShiftReport\server\data root@IP_CUA_VPS:/tmp/data
```

Trên VPS:

```bash
systemctl stop shiftreport
rm -rf /opt/shiftreport/server/data && mv /tmp/data /opt/shiftreport/server/data
rm -f /opt/shiftreport/server/data/zalo-session.json   # đăng nhập Zalo lại trên máy chủ
chown -R shiftreport:shiftreport /opt/shiftreport/server/data
systemctl start shiftreport
```

Không chuyển thì app tự tạo dữ liệu mẫu trống; tạo nhân viên bằng trang Nhân viên hoặc `npm run add-users`.

## Bước 5. Kết nối Zalo trên máy chủ

Vào **Kết nối Zalo** → quét mã QR bằng tài khoản Zalo gửi tin → chọn nhóm cho chi nhánh → bật các thông báo cần dùng.

## Hằng ngày

| Việc | Lệnh trên VPS |
|---|---|
| Cập nhật bản mới (sau khi push GitHub) | `bash /opt/shiftreport/deploy/update.sh` |
| Xem log | `journalctl -u shiftreport -f` |
| Khởi động lại | `systemctl restart shiftreport` |
| Sao lưu ngay | `shiftreport-backup` |
| Bản sao lưu | `/opt/shiftreport-backup/` (giữ 14 ngày) |

Nên tải bản sao lưu về máy tính mỗi tuần, phòng khi VPS hỏng:

```powershell
scp -r root@IP_CUA_VPS:/opt/shiftreport-backup D:\SaoLuu\ShiftReport
```
