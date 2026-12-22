# Backend · 4Skill For Life

Sprint 1 dùng ASP.NET Core .NET 10, EF Core/Npgsql và PostgreSQL 17 cục bộ. Các endpoint đọc dùng truy vấn SQL chạy qua kết nối của DbContext để tận dụng view quyền và projection sẵn có. Hai migration SQL là nguồn cấu trúc DB. Mỗi migration và bản ghi lịch sử được ghi trong cùng giao dịch. /health/ready là đầu dò vận hành ngoài contract.

## Bắt đầu trên Windows

Mở PowerShell ở thư mục BE và bật Docker Desktop.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\local.ps1 init
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\local.ps1 serve
```

init tạo mật khẩu local và mã mời trong BE/.env, chạy container PostgreSQL, áp dụng 001 và 002, tạo một khóa công khai, một khóa riêng và một bài nháp để kiểm tra quyền. .env được Git bỏ qua. Dùng username demo-owner và FOURSKILL_OWNER_PASSWORD để đăng nhập chủ khóa. Đăng ký tài khoản học viên bằng FOURSKILL_INVITE_CODE và mật khẩu từ 12 ký tự. Mã mời mẫu dùng tối đa 20 lần và hết hạn sau 7 ngày. Hãy bảo vệ file .env.

- PostgreSQL ở 127.0.0.1:55432. Dữ liệu nằm trong Docker volume của dự án fourskill-local.
- API ở https://localhost:7248 và http://localhost:5086. Dùng HTTPS để trình duyệt chấp nhận cookie Secure. Nếu chưa tin cậy chứng chỉ local, dùng dotnet dev-certs https --trust.
- local.ps1 migrate chỉ chạy migration chưa ghi lịch sử. local.ps1 seed chạy lại thao tác seed có thể lặp. local.ps1 stop dừng PostgreSQL và giữ volume.
- Chạy migrate trong database trống khi khởi tạo mới. Nếu đã tự chạy SQL bằng psql trước đó, cần xác minh và đồng bộ bảng lịch sử public.fourskill_schema_history trước khi dùng runner.
- Dùng ConnectionStrings__Learning qua cấu hình môi trường khác khi cần. Cấu hình BrowserOrigins cho origin của frontend nếu proxy đổi host. Tránh bật dữ liệu mẫu ở môi trường triển khai thật.

## Mười thao tác Sprint 1

| Nhóm | Endpoint |
|---|---|
| Tài khoản | POST /api/v1/auth/register · POST /api/v1/auth/login · POST /api/v1/auth/logout · GET /api/v1/me |
| Khóa học | GET /api/v1/courses · GET /api/v1/courses/{courseId} · GET /api/v1/lessons/{id} |
| Danh mục | GET /api/v1/me/practice-activities · GET /api/v1/me/decks · GET /api/v1/cards?activityIds=... |

Cookie phiên chứa token ngẫu nhiên, DB giữ giá trị băm. Đăng nhập thông thường dùng cookie phiên và giới hạn phía server 12 giờ. Ghi nhớ dùng tối đa 30 ngày. Đăng ký khóa hàng mã mời. Đọc khóa dựa trên course_access và loại nội dung trong thùng rác. Người học chỉ thấy bài đã xuất bản. Danh mục đề và thẻ chỉ dùng bài đã xuất bản. Batch trả 403 nếu một bộ trong lô không truy cập được.

Frontend đang chạy mock có thể tiếp tục sử dụng cấu hình riêng. Chỉ chuyển toàn UI sang HTTP khi các API phụ thuộc đã sẵn sàng. Dashboard, preferences, startRun, lưu tiến độ, nộp bài và requestAccess thuộc các phần sau. Các giá trị runId mới ban đầu là null. Media trong seed dùng liên kết mẫu, không tải file thật.


## Kiểm tra Sprint 1

Khi local.ps1 serve đang chạy, mở terminal thứ hai ở BE và chạy python -X utf8 verify.py.
Kịch bản dùng tài khoản chủ khóa mẫu và đăng ký thêm một học viên trong PostgreSQL local.
Mỗi lượt thành công tiêu thụ một lần dùng mã mời. Khi hết lượt hoặc hết hạn, cấu hình mã mới trong BE/.env rồi chạy local.ps1 seed.
Chứng chỉ dev chỉ được bỏ kiểm tra trong kịch bản loopback này.
