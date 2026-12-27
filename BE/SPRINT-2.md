# Sprint 2 — điểm tiếp tục

Bản làm việc đã chép vào BE ở thư mục chính. Worktree backend/sprint-2 chứa BE, các thay đổi FE nằm ở thư mục chính. Chưa commit hoặc push Sprint 2. Khi tiếp tục hãy kiểm tra git status ở cả hai nơi, giữ các sửa đổi của Antigravity và loại .env, bin, obj khỏi commit.

## Kiến trúc 3 lớp

- FourSkill.Api tiếp nhận HTTP, kiểm tra phiên, cookie và nguồn yêu cầu, cấp URL media có thời hạn.
- FourSkill.Application kiểm tra nghiệp vụ và định nghĩa interface cho lưu trữ.
- FourSkill.Infrastructure thực thi interface bằng PostgreSQL, EF Core, Npgsql và lưu tệp. SQL trong database/003–006 xử lý cả giao dịch và kiểm tra quyền sát dữ liệu.
- API gọi Application. Program đăng ký Infrastructure qua DI. Khi thêm nghiệp vụ, đặt quy tắc ở Application và truy vấn ở Infrastructure.

## Chạy local

Dùng database development. Ở BE với .env đã có, chạy lần lượt trong PowerShell:

```powershell
.\local.ps1 migrate
.\local.ps1 serve
```

Nếu tạo database mới dùng local.ps1 init trước khi serve. Ở FE mở terminal khác:

```powershell
$env:VITE_API_MODE='http'
$env:VITE_PROXY_TARGET='http://127.0.0.1:5086'
npm run dev -- --host localhost --port 5173 --strictPort
```

Dùng http://localhost:5173 và chứng chỉ HTTPS development cho https://localhost:7248. Ở BE chạy python -X utf8 verify_sprint2.py khi API đã chạy. Script dùng phần đăng nhập của verify.py, lưu lại tùy chọn demo, đăng ký tài khoản thử bằng một lượt invite, tạo dữ liệu rồi đưa khóa thử vào thùng rác. Chỉ chạy với DB thử nghiệm.

## Tài liệu và dung lượng

Link Drive và YouTube lưu tham chiếu. Mỗi học viên cần quyền Google tương ứng cho Drive. Chọn ACT01 rồi nhập URL HTTPS drive.google.com để tạo driveVideo. Kho tài liệu gửi tệp qua PUT trước khi xác nhận. Khi nhập CSV, XLSX hay PDF, tệp cũng được tải vào kho khóa học. PDF dùng làm tài liệu. Cần kiểm tra tệp đã có trước khi nhập lại để tránh lưu trùng.

Development thiếu R2__AccountId dùng ổ đĩa local. Khi triển khai R2 đặt R2__AccountId, R2__Bucket, R2__AccessKeyId, R2__SecretAccessKey và Media__PublicBaseUrl (HTTPS của API), BrowserOrigins__0 (origin FE). Giữ bí mật trong cấu hình máy chủ. Link Drive vẫn theo quyền Google. Tài liệu người dùng tải từ máy chiếm dung lượng kho ứng dụng.

## Trạng thái và việc kế tiếp

Đã kiểm tra build .NET, TypeScript và luồng API local trên PostgreSQL gồm thiết lập dashboard, khóa học, quyền hai tài khoản, sao chép, kho, PUT và Range, nhập danh sách YouTube, PDF, CSV. Dashboard hiện chỉ trả W05 (các khóa truy cập được, mới tạo trước) và W08 (thẻ đến hạn). W05 cần dữ liệu tiến trình để tiếp tục đúng bài.

Tiếp theo kiểm tra trình duyệt ở chế độ HTTP, nhất là đăng nhập, upload khác origin, mở video Drive, nhập Excel và lỗi khi upload lại. Kiểm tra R2 thật, playlist với API key và đối chiếu các operationId với OpenAPI trước khi chốt Sprint 2. Chưa kiểm tra trên môi trường production.
