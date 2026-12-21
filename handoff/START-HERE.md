# Gemini · 4Skill For Life · bàn giao UI v1.0.0

## Prompt để chủ dự án gửi Gemini

> Bạn phụ trách frontend 4Skill For Life. Đọc START-HERE.md và SCREENS.md trong thư mục handoff, sau đó đọc các yêu cầu liên quan trong GEMINI.md và đối chiếu contracts/README.md, contracts/openapi.yaml. Tôi cho phép dựng bản UI thử nghiệm đợt 1 bằng React, Vite và TypeScript với mock theo API v1.0.0. Hãy triển khai trong FE, ưu tiên desktop, giao diện tiếng Việt. Làm trọn luồng Dashboard → Thư viện → Chi tiết khóa → Học bài, gồm Day 01 và bài nghe 10 track. Dùng handoff/fixtures.json qua lớp mock. Kiểm tra điều hướng, trạng thái trống, mất quyền và tên dài. Kết thúc bằng hướng dẫn chạy, danh sách file đã sửa, các điểm còn thiếu dữ liệu và chờ tôi duyệt giao diện trước đợt 2.

## Cách đọc và phạm vi

1. SCREENS.md quy định trải nghiệm và tiêu chí nghiệm thu theo đợt. Route trình duyệt là đề xuất. GEMINI.md lưu 62 yêu cầu và các gợi ý còn mở. Giữ đúng nhãn chờ duyệt. Prompt trên cho phép prototype đợt 1. Việc chốt nghiệp vụ để tích hợp thật theo mục 6 của GEMINI.md.
2. Tìm operationId trong contracts/README.md rồi tra schema trong contracts/openapi.yaml. Kiểu sinh sẵn nằm ở contracts/schema.d.ts, adapter HTTP là contracts/client.ts. Chỉ sửa FE. Nếu môi trường chỉ nhận tài liệu, trả mã theo đường dẫn tương đối trong FE và lệnh chạy. Báo xung đột theo màn hình, thao tác, operationId và trường còn thiếu.
3. fixtures.json dùng cấu trúc operationId → khóa kịch bản hoặc UUID → response body. Dùng listCourses.available hoặc empty. Lấy id của khóa để tra getOutline[id], rồi lessons[].id trong chapter để tra getLesson[id]. Dùng getDashboard.returning, getUsage.nearLimit, listCards[activityId], getAttempt.active, getResult.submitted. Kết quả mẫu cố định 50% minh họa lượt đã nộp. Khi mô phỏng lượt mới, giữ riêng trạng thái, tránh hiển thị điểm mẫu như điểm thật. Dùng ví dụ Problem từ OpenAPI cho lỗi.
4. Tách adapter mock và HTTP. Khởi tạo mock bằng bản sao dữ liệu, lưu tương tác trong phiên, cung cấp cách reset trong môi trường dev. Khi chuyển sang API thật dùng createLearningClient và đường dẫn trong contract. Để dependency openapi-fetch có thể resolve từ FE độc lập, có thể sinh lại schema và đặt adapter cùng thư mục FE/src/api. Không sửa tay kiểu sinh tự động.
5. SAMPLES.md trỏ tới file tham khảo trên máy chủ dự án. Khi chỉ có gói ZIP, dùng fixture và khung xem trước mô phỏng. Các UUID, video example.org và assetId mẫu chỉ có ý nghĩa trong mock. Chỉ dùng nội dung demo được phép cho phát thử. Đừng yêu cầu mật khẩu, cookie hoặc quyền truy cập toàn bộ Drive.

## Prompt tiếp theo sau khi duyệt đợt 1

> Tiếp tục đợt 2 trong handoff/SCREENS.md trên nền UI đã duyệt. Dùng lại component, route, lớp dữ liệu và kiểu API. Hoàn thành luồng làm đề → nộp → chữa, ôn thẻ và luyện Nói–Viết. Cho tôi biết màn hình nào dùng dữ liệu giả và thao tác nào cần BE.

> Sau khi tôi duyệt đợt 2, triển khai đợt 3 theo SCREENS.md. Ưu tiên phân quyền, kho tài liệu và nhập liệu. Mô phỏng upload, mời và chia sẻ trong môi trường dev. Ghi lại các khoảng trống của contract trước khi tích hợp.
