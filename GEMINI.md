# 4Skill For Life — Yêu cầu sản phẩm và hướng dẫn cho Gemini

Bản 0.11 · 19/12/2026 · Đã ghi nhận vòng 01–03, các câu 4.1–4.3 và vòng 05–06. Có 62 yêu cầu. Đã đối chiếu Google Sheets bước đầu.

> **API v1.0.0 · 21/12/2026** Đã soạn [OpenAPI](contracts/openapi.yaml) và [bảng ánh xạ 90 thao tác, quyền và hướng dẫn mock](contracts/README.md). Chủ dự án duyệt theo mục 6 trước khi Gemini triển khai UI. Các quyết định còn mở trong biên bản có phương án v1 tại README.

## 1. Vai trò và phạm vi

- Chủ dự án quyết định nghiệp vụ, phạm vi MVP và duyệt thay đổi.
- Codex tổng hợp yêu cầu, thiết kế dữ liệu, API Contract và triển khai backend trong thư mục BE.
- Gemini thiết kế UI/UX và triển khai frontend trong thư mục FE theo yêu cầu và contract đã duyệt.
- Khi tài liệu và contract mâu thuẫn, ghi lại màn hình, thao tác, dữ liệu thiếu và tác động để chủ dự án cùng Codex giải quyết trước khi triển khai phần liên quan.

## 2. Yêu cầu đã xác nhận ở vòng 01

| ID | Yêu cầu | Hệ quả đối với giao diện |
| --- | --- | --- |
| R01 | Phục vụ chủ dự án và nhóm bạn bè | Phân biệt dữ liệu học tập của từng người. Chia sẻ theo R11. Đăng ký theo R19. |
| R02 | Luyện TOEIC bốn kỹ năng và giao tiếp thực tế | Giúp người học tìm nội dung Listening, Reading, Speaking và Writing. |
| R03 | Có lộ trình đề xuất và được tự do chọn bài | Cho phép mở bài bất kỳ trong phạm vi được truy cập, kể cả khi chưa hoàn thành bài trước. |
| R04 | Ưu tiên laptop và PC | Ưu tiên thao tác trên màn hình desktop. Chưa chốt PWA hoặc thiết kế riêng cho mobile. |
| R05 | Giao diện tiếng Việt, giữ thuật ngữ học bằng tiếng Anh | Dùng các nhãn như “Luyện đề”, “Tiếp tục học”, “Listening”, “Flashcard”. |
| R06 | Người dùng tự thêm tài liệu | Hiển thị nội dung từ dữ liệu. Không gắn cố định tên khóa, số bài, video hay file trong component. Phạm vi tạo nội dung theo R11–R16. |
| R07 | Người dùng có thể nhập thông tin cá nhân hóa | Điểm hiện tại, điểm mục tiêu, thời lượng học mỗi ngày, số từ mỗi ngày, kỹ năng yếu, lịch học tuần và mục tiêu hoàn thành khóa. Chưa chốt trường bắt buộc hay thuật toán đề xuất. |
| R08 | Theo dõi tiến bộ và xây dựng thói quen học hằng ngày | Người học cần biết đã học gì và có thể học gì tiếp theo. Chỉ số cụ thể còn mở. |
| R09 | Quản lý tài liệu và hướng tới các chứng chỉ khác | IELTS là định hướng tương lai. Chưa đưa vào phạm vi phát hành đầu tiên. |

## 3. Học liệu hiện có

Nguồn ban đầu là Google Drive. Video bài giảng nằm trên YouTube ở chế độ Unlisted. Có audio phục vụ làm đề. Chưa kiểm kê cấu trúc thư mục, định dạng từng file, các cột trong Google Sheets, đáp án và transcript.

1. Khóa 48 ngày lấy gốc tiếng Anh
2. TOEIC Listening & Reading
3. Bổ trợ kỹ năng nghe
4. TOEIC Speaking & Writing
5. Luyện đề
6. Từ vựng Flashcard

Đây là các nhóm học liệu ban đầu. Không mặc định mỗi nhóm tương ứng một trang hay một loại khóa học riêng trong code.

## 4. Công nghệ

| Phần | Lựa chọn cốt lõi | Công cụ đề xuất, có thể điều chỉnh |
| --- | --- | --- |
| FE | React, Vite, TypeScript | Tailwind CSS, shadcn/ui, React Router, Lucide React, Motion |
| Dữ liệu và form | Client sinh từ OpenAPI | Orval, Axios, TanStack Query, Zustand, React Hook Form, Zod |
| Trình học | YouTube IFrame API, audio, PDF | WaveSurfer.js, React-PDF, Recharts cho thống kê |
| BE | C#, ASP.NET Core Web API, .NET 10 LTS | EF Core, Npgsql, Identity, FluentValidation, Serilog, AWS SDK for .NET |
| Lưu trữ | PostgreSQL, Cloudflare R2, YouTube | R2 private bucket và URL có thời hạn do BE cấp |
| Contract | Contract-first, OpenAPI 3.1 YAML | Spectral, Prism, Scalar, oasdiff, Postman |
| Kiểm thử và vận hành | Chưa chốt môi trường triển khai | Vitest, Playwright, xUnit, Testcontainers, Docker Compose, GitHub Actions |

PostgreSQL lưu dữ liệu nghiệp vụ, tiến trình, mã video và tham chiếu file. R2 lưu audio, PDF, hình ảnh và có thể lưu bản ghi Speaking. YouTube phát video trực tiếp. Unlisted cho phép người có link chia sẻ lại. Google Drive là nguồn ban đầu, chưa chốt đồng bộ tự động.

Kiến trúc BE dự kiến là Modular Monolith kết hợp Clean Architecture. Identity, JWT và refresh token là phương án đang xem xét. Đã chốt cách đăng nhập theo R20, chưa chốt kỹ thuật quản lý phiên.

## 5. Đề xuất màn hình để tiếp tục phỏng vấn

Các dòng dưới đây là đề xuất thiết kế, chưa phải danh sách tính năng MVP đã duyệt. Tên màn hình chỉ mô tả chức năng, chưa ấn định route.

| Màn hình | Người học cần làm gì | Gợi ý bố cục desktop và tương tác |
| --- | --- | --- |
| Tổng quan | Tiếp tục học, xem nhiệm vụ gợi ý và tiến độ | Ưu tiên bài đang học và hành động tiếp tục. Khi chưa có lịch sử, cho phép khám phá khóa học. |
| Hồ sơ và mục tiêu | Nhập hoặc chỉnh sửa thông tin R07 | Nhóm theo mục tiêu thi, thời gian học và kỹ năng. Phân biệt chưa nhập với giá trị 0. |
| Lộ trình | Xem đề xuất và tự chọn bài khác | Hiển thị bài gợi ý cạnh danh sách bài có thể mở. Không khóa theo thứ tự học. |
| Thư viện khóa học | Tìm khóa, xem cấu trúc, chọn bài | Danh sách từ API, hiển thị tiến độ nếu có. Không giả định khóa nào cũng có chương. |
| Bài học | Xem video, đọc PDF, nghe audio | Vùng nội dung chính rộng, danh sách bài bên cạnh. Chỉ hiển thị công cụ phù hợp với tài nguyên hiện có. |
| Kho tài liệu | Thêm, tìm và mở tài liệu | Phân biệt thêm link và tải file. Hiển thị tiến trình tải, lỗi và cách thử lại nếu được hỗ trợ. |
| Luyện nghe | Nghe lại đoạn khó, chép chính tả, shadowing | Đặt điều khiển phát gần vùng nhập. Chỉ hiển thị transcript hoặc mốc câu khi có dữ liệu. |
| Reading, Speaking, Writing | Đọc và trả lời, ghi âm hoặc soạn bài viết | Hiển thị đề cạnh vùng trả lời. Cần chốt cách lưu, chấm và phản hồi cho từng kỹ năng. |
| Thư viện đề | Chọn đề, chế độ luyện hoặc thi | Dự kiến Full Test, Mini Test và luyện theo Part. Chờ xác nhận quy tắc từng chế độ. |
| Làm đề | Xem hình, đọc đoạn văn, nghe audio và chọn đáp án | Nội dung chính cạnh bảng câu hỏi. Làm rõ câu đang chọn, đã trả lời, đánh dấu, thời gian và nộp bài. |
| Chữa đề | Xem kết quả và hiểu lỗi sai | Đối chiếu lựa chọn với đáp án được phép xem. Chỉ hiện giải thích khi có. |
| Flashcard | Chọn bộ từ, lật thẻ, tự đánh giá | Thẻ ở trung tâm, điều hướng trước/sau, tiến độ trong bộ. Chưa chốt lịch ôn cách quãng. |
| Ghi chú và thống kê | Tìm lại kiến thức, xem tiến bộ | Xem xét ghi chú theo bài, sổ câu sai, biểu đồ theo kỹ năng và khoảng thời gian. |
| Quản lý nội dung | Biên soạn, sắp xếp và chia sẻ | Áp dụng R11–R18 và các quyền ở mục 8. |

Tham khảo Study4 cho trải nghiệm luyện và chữa đề, Quizlet cho Flashcard. Chủ dự án cũng đề nghị tham khảo YouPass.vn, chưa chỉ định tính năng cụ thể. Phong cách hình ảnh, màu sắc, font và bố cục điều hướng chưa chốt.

## 6. Quy trình API Contract trước khi Gemini viết UI

1. Hoàn tất phỏng vấn, xác định MVP, quyền truy cập, quy tắc nghiệp vụ, luồng người dùng và tiêu chí nghiệm thu.
2. Thiết kế mô hình dữ liệu và đối chiếu từng thao tác trên màn hình với dữ liệu cần đọc hoặc ghi.
3. Codex soạn OpenAPI 3.1 tại đường dẫn dự kiến `contracts/openapi.yaml`. Quy định operationId, xác thực, quyền, request, response, trường bắt buộc, nullable, validation, mã lỗi và ví dụ.
4. Kiểm tra contract bằng lint, giải quyết các tham chiếu, chạy mock và thử sinh TypeScript client. Đối chiếu các luồng thành công, dữ liệu trống và lỗi.
5. Chủ dự án duyệt phiên bản contract và bảng ánh xạ thao tác UI với operationId. Ghi rõ phiên bản trong tài liệu bàn giao.
6. Gemini triển khai FE với client đã sinh và mock theo contract. Codex triển khai BE cùng phiên bản. Kiểm thử tích hợp trước khi phát hành.

### Quy ước cho Gemini khi bắt đầu triển khai

- Không tự đặt endpoint, field, enum hay kiểu dữ liệu. Không sửa tay client đã sinh. Dùng mock theo contract, không nhúng dữ liệu mẫu cố định vào giao diện sản phẩm.
- FE không kết nối trực tiếp PostgreSQL và không giữ secret R2. Thiết kế cách xin lại URL hết hạn theo contract.
- Điểm chính thức và thời gian thi do BE quản lý. Cần chốt cách lưu nháp, xử lý gửi lại khi mất mạng và thời điểm được xem đáp án. Đề xuất tách dữ liệu làm bài khỏi dữ liệu chữa bài.
- Mỗi màn hình cần mô tả mục đích, route, quyền, thành phần, hành động, operationId, ánh xạ trường dữ liệu, validation, trạng thái tải, trống, lỗi, thiếu quyền và tiêu chí nghiệm thu.
- Nếu thiếu dữ liệu, ghi yêu cầu thay đổi contract trước khi sửa FE hoặc BE. Sau khi duyệt thay đổi, cập nhật mock, sinh lại client và chạy kiểm thử.

## 7. Vòng 02 — Học liệu, quyền sở hữu và nhập nội dung

### Yêu cầu đã xác nhận ngày 19/12/2026

| ID | Quyết định | Hành vi cần thể hiện |
| --- | --- | --- |
| R10 | Học liệu chia theo các sheet tương ứng nhóm ở mục 3. Link YouTube lưu trong Google Sheets. | Xem kết quả đối chiếu tại mục 11. Chưa giả định tên cột hoặc mỗi hàng tương ứng một bài. |
| R11 | Người dùng tạo nội dung trong khóa học của mình. Mặc định Private, chỉ chủ sở hữu xem. | Người tạo chủ động chọn Shared và chỉ định từng người được xem. Không mặc định chia sẻ với cả nhóm. |
| R12 | Người dùng có thể tạo khóa, chương, bài, văn bản, trắc nghiệm, đề TOEIC, bộ Flashcard, thêm link YouTube hoặc website, PDF, audio và hình ảnh. | Hỗ trợ nhập Excel/CSV và sao chép khóa được chia sẻ về kho cá nhân. Quyền Duplicate theo R25 và hạn mức theo R29. Hướng tới cho phép người dùng nhập đủ các loại học liệu như khi nhập từ BE. |
| R13 | Bốn cấp gồm Khóa học → Chương → Bài học → Hoạt động học tập. | Một bài có nhiều tài nguyên cùng loại. Quyền sắp xếp theo R42. |
| R14 | Thêm thủ công một hoặc nhiều file. | Luôn mở hộp thoại cho phép giữ hoặc sửa tên hiển thị từng file. Giữ tên gốc riêng và không đổi tên file trên máy. |
| R15 | Tải cả thư mục và giữ cấu trúc con. | Giữ đường dẫn tương đối kể cả khi hai thư mục có file trùng tên. Chưa tự động quy đổi mỗi thư mục thành chương hoặc bài. |
| R16 | Nhập danh sách link YouTube, playlist và đề từ PDF. | Cho kiểm tra, sửa câu hỏi trích xuất từ PDF trước khi lưu. |
| R17 | Mong muốn kho cá nhân giống Google Drive trong phạm vi khả thi. | Ưu tiên duyệt theo thư mục và quản lý tài nguyên. Danh sách tiện ích bên dưới là đề xuất. |
| R18 | Người dùng thêm, xóa và đặt trạng thái bài Unpublished hoặc Published. | Phân biệt với phạm vi khóa học theo R24. |

### Đề xuất cho giao diện và API Contract, chờ duyệt

- Hộp thoại nhập file hiển thị thư mục đích, tên gốc, tên hiển thị sửa được, dung lượng, trạng thái từng dòng và tổng dung lượng sau nhập. Cho bỏ từng dòng, hủy hoặc xác nhận. Nếu lỗi một phần, cho thử lại riêng file lỗi.
- Bổ sung nhập từ Google Sheets sau khi xem mẫu. Cho ánh xạ cột, xem trước, báo dòng lỗi và phát hiện link trùng trước khi tạo bài. Không tự yêu cầu quyền truy cập Drive.
- Kho tài liệu có thể hỗ trợ tìm kiếm, lọc loại file, tag, yêu thích, gần đây, xem trước, di chuyển và sao chép. Thùng rác và khôi phục theo R35. Đề xuất dùng lại một file trong nhiều bài bằng tham chiếu. Xóa liên kết khỏi bài khác với xóa file gốc.
- Trước khi khóa contract cần chốt ánh xạ thư mục vào khóa học và phạm vi tính năng nhập ở MVP.

### Cloudflare R2 Standard — hạn mức đã chốt, cách thực thi đề xuất

- Đã chốt 1 GB mỗi tài khoản và 9 GB toàn hệ thống. Áp dụng đồng thời cả hai giới hạn. Các quy tắc cảnh báo và tính dung lượng dưới đây là đề xuất.
- Cảnh báo ở 80% cho cá nhân và toàn nhóm. BE kiểm tra cả hai hạn mức, tính cả dung lượng đang giữ chỗ khi có nhiều lượt tải đồng thời. Khi đầy, cho tiếp tục học và thêm link, chặn lượt tải vượt mức, giải thích rõ hạn mức nào đã hết.
- Tính file lưu thực tế một lần cho người tải lên theo R32. Chia sẻ bằng quyền truy cập hoặc dùng lại tham chiếu không tạo bản sao. File còn trong thùng rác vẫn chiếm chỗ. Link YouTube không tốn R2 nếu không lưu thêm file.
- [Bảng giá Cloudflare R2](https://developers.cloudflare.com/r2/pricing/) tra ngày 19/12/2026. Standard miễn phí 10 GB-tháng, 1 triệu thao tác lớp A và 10 triệu lớp B mỗi tháng cho tài khoản. Truyền dữ liệu ra Internet miễn phí. Giới hạn dung lượng ứng dụng không bảo đảm mọi thao tác đều miễn phí. Đo lại sau khi kiểm kê audio và PDF.

## 8. Vòng 03 — Tài khoản và phân quyền

### Quyết định ngày 19/12/2026

| ID | Yêu cầu đã xác nhận | Hành vi giao diện và nghiệp vụ |
| --- | --- | --- |
| R19 | Đăng ký bằng mã mời hoặc đường dẫn mời do Admin cấp. | Hỗ trợ nhập mã và mở liên kết mời. Không mở đăng ký tự do. |
| R20 | Đăng nhập bằng email hoặc username cùng mật khẩu. | Một ô “Email hoặc tên đăng nhập”, mật khẩu, “Ghi nhớ đăng nhập” và “Quên mật khẩu”. |
| R21 | Hai vai trò hệ thống là Admin và User. | Quyền cộng tác trên từng khóa tách khỏi vai trò hệ thống. |
| R22 | Hồ sơ gồm avatar, họ tên, username, email, ngày sinh, trình độ, điểm TOEIC hiện tại và mục tiêu theo kỹ năng, mục tiêu học, thời lượng và số từ mỗi ngày, kỹ năng yếu, kỹ năng ưu tiên và lịch tuần. | Loại bỏ giới tính, tiểu sử ngắn và ngày thi dự kiến. Không dùng ngày thi để tính lộ trình. |
| R23 | Thiết lập lần đầu có thể bỏ qua và quay lại trong Cài đặt. | Cho phép vào Dashboard khi chưa có mục tiêu. |
| R24 | Khóa mặc định Private. Shared cho người được chọn qua username/email. Public cho toàn bộ thành viên website. | Tách phạm vi khóa khỏi trạng thái bài. Bài Unpublished dành cho biên soạn. Người học chỉ thấy bài Published trong khóa có quyền truy cập. |
| R25 | Chủ khóa có thể cấp Viewer (xem và học), Editor (sửa nội dung), Contributor (thêm tài liệu), Download (tải file) và Duplicate (sao chép khóa). | Không cấp Reshare. Không dùng link mời tài khoản làm link chia sẻ khóa. |
| R26 | Chỉ người học và Admin được xem dữ liệu học cá nhân. | Gồm tiến độ, thời gian học, điểm, lịch sử làm đề, ghi chú, Flashcard cá nhân, bản ghi Speaking và bài Writing. Quyền chủ khóa hoặc cộng tác viên không cấp quyền xem dữ liệu của người khác. |
| R27 | Đổi mật khẩu, quên mật khẩu qua email gửi đến Gmail và ghi nhớ đăng nhập. | Đề xuất gửi liên kết đặt lại mật khẩu đến email đã đăng ký. Không gửi mật khẩu qua email. |
| R28 | Với tài liệu Private, Admin thường chỉ xem dung lượng và số lượng file. | Chỉ mở nội dung khi xử lý sự cố qua cơ chế đặc biệt có nhật ký. Xem phân quyền chi tiết tại R34. |
| R29 | Hạn mức 1 GB/tài khoản và 9 GB toàn hệ thống. | Không mặc định có chức năng tùy chỉnh hạn mức. Chưa chốt mức tối đa từng file. |

### Bổ sung vòng 03 — Đã xác nhận ngày 19/12/2026

| ID | Quyết định | Hành vi cần kiểm thử |
| --- | --- | --- |
| R30 | Admin tạo mã mời tự động, đặt số lượt dùng và hạn dùng hoặc không giới hạn thời gian. | Admin sao chép mã hoặc link, xem số lượt và danh sách người đã dùng, vô hiệu hóa mã. Từ chối mã hết hạn, hết lượt hoặc đã vô hiệu hóa. |
| R31 | Khi được cấp Duplicate, người nhận tạo bản sao độc lập trong tài khoản của mình. | Sửa, xóa hoặc thu hồi quyền với khóa gốc không làm thay đổi bản sao. Phân biệt sao chép với quyền chia sẻ lại ở R25. |
| R32 | Dung lượng tính cho người tải file lên, kể cả Contributor. | B tải 100 MB vào khóa của A thì trừ 100 MB vào dung lượng còn lại của B và toàn hệ thống. Hạn mức cá nhân của A giữ nguyên. |
| R33 | Khi thu hồi quyền, người nhận mất truy cập khóa gốc nhưng giữ lịch sử học, tiến trình, điểm và ghi chú cá nhân. | Khi được cấp lại quyền, tiếp tục từ tiến trình đã lưu. Không xóa dữ liệu học khi thu hồi quyền. |
| R34 | Admin xem thông tin tài khoản, dung lượng, số lượng khóa và file, thời gian học, tiến độ, điểm và lịch sử làm đề. | Nội dung ghi chú, Flashcard cá nhân, bản ghi Speaking, bài Writing và tài liệu Private chỉ được mở khi xử lý sự cố qua cơ chế đặc biệt có nhật ký. Phân quyền này áp dụng cả ở BE. |
| R35 | Nội dung người dùng xóa được đưa vào thùng rác trong 15 ngày và có thể khôi phục trong thời hạn đó. | Hết 15 ngày thì xóa vĩnh viễn mục đã xóa. Hiển thị thời hạn khôi phục. Không mặc định thêm chức năng dọn sớm. |

### Lưu ý thiết kế, chưa chốt cách triển khai

- Nếu tái sử dụng file vật lý cho bản sao, chỉ xóa file khi không còn tham chiếu cần giữ. Cách tính hạn mức cho bản sao cần thống nhất trước khi viết contract.
- Cần xác định quyền xem bản nháp của Editor và Contributor. Phân biệt quyền truy cập khóa với quyền xem dữ liệu cá nhân của người học.

## 9. Vòng 04 — Dashboard và lộ trình học tập

### Đã xác nhận ngày 19/12/2026

| ID | Quyết định | Ý nghĩa với giao diện |
| --- | --- | --- |
| R36 | 4.1 A+B+C. Dashboard đơn giản khi mở, đủ thông tin và tùy chỉnh được. | Ưu tiên tiếp tục học. Cho phép ẩn, hiện và sắp xếp widget theo người dùng. |
| R37 | 4.2 Chọn 17 trong 20 widget. | Danh sách bên dưới là phạm vi Dashboard. Không bắt buộc hiện tất cả cùng lúc. |
| R38 | 4.3 A+B+C+E. Người dùng tự tạo lộ trình, chọn mẫu của Admin hoặc nhận đề xuất dựa trên mục tiêu, trình độ và thời gian học. | Cho phép sửa lộ trình đề xuất và tự chọn bài theo R03. Không yêu cầu AI hay thi đầu vào. |

**Widget được chọn**

- W01 Lời chào, W02 Chuỗi ngày học, W03 Thời gian học hôm nay, W04 Nhiệm vụ hôm nay, W05 Tiếp tục học.
- W06 Tiến độ khóa học, W07 Tiến độ từ vựng, W08 Thẻ cần ôn, W09 Điểm TOEIC hiện tại và mục tiêu.
- W11 Hoạt động tuần, W13 Kết quả thi gần đây, W15 Tài liệu vừa mở, W16 Thao tác nhanh, W17 Bài học đề xuất, W18 Từ vựng mỗi ngày, W19 Thử thách mỗi ngày, W20 Ghi chú gần đây.

Loại khỏi Dashboard W10 biểu đồ năng lực bốn kỹ năng, W12 lịch nhiệt hoạt động và W14 phân tích điểm yếu.

### Gợi ý chờ duyệt — chưa đưa vào API Contract

- Mặc định hiện W05, W04, W08, W03, W16. Khi chưa có lịch sử học, thay nội dung W05 bằng lựa chọn bắt đầu từ lộ trình mẫu hoặc khóa học. Lưu bố cục theo tài khoản và có nút khôi phục mặc định.
- 4.4 A+B. Timeline để xem giai đoạn, Calendar để xem lịch tuần. Dùng chung dữ liệu với Study Planner. Để Kanban cho giai đoạn sau.
- 4.5 C. Hỗ trợ cả mười dạng nhiệm vụ đã nêu gồm thời lượng, bài học, từ mới, ôn thẻ, câu hỏi theo Part, nghe chép chính tả, nói, viết, Mini Test và nhiệm vụ tùy chỉnh. Cho tự tạo hoặc sinh từ lộ trình.
- 4.6 C. Tự ghi nhận nhiệm vụ hệ thống từ hoạt động thực tế. Nhiệm vụ cá nhân có thể tích thủ công.
- 4.7 C+E. Lưu lịch sử ngày cũ, cho dời lịch hoặc bỏ qua. Không tự dồn sang hôm sau.
- 4.8 B. Tính thời gian phát audio/video thực và tương tác học. Vẫn tính nghe khi chuyển tab. Gộp khoảng thời gian trùng, tạm dừng khi không có phát media và không hoạt động quá lâu.
- 4.9 Có, tùy chọn sau MVP. Pomodoro mặc định 25 phút học, 5 phút nghỉ, chỉnh được và duy trì khi chuyển trang. Không cộng thêm thời lượng đã ghi nhận ở 4.8.
- 4.10 Có. Ưu tiên lịch tuần, lặp lịch, gắn bài hoặc đề và dời buổi. Dùng chung lịch ở 4.4.
- 4.11 A. Dashboard riêng tư, không xếp hạng bạn bè.
- 4.12 W16 mặc định gồm Ôn Flashcard, Luyện nghe, Thêm từ, Tạo nhiệm vụ và Ghi chú nhanh. Tiếp tục học đã có ở W05. Cho đổi các lối tắt theo tính năng có sẵn.

- 4.13–4.15 Các ý tưởng để xem xét sau gồm tìm kiếm toàn hệ thống bằng Ctrl + K, chế độ tập trung và khôi phục phiên học.

## 10. Vòng 05 — Quản lý khóa học và trình học

Đã ghi nhận ngày 19/12/2026. Mỗi dòng tương ứng một câu từ 5.1 đến 5.15. Dùng các quyết định này khi chi tiết hóa màn hình ở mục 5.

| ID | Tính năng | Yêu cầu đã xác nhận |
| --- | --- | --- |
| R39 | Thư viện | Tất cả khóa có quyền xem, khóa của tôi, đang học, đã hoàn thành, được chia sẻ với tôi, công khai, yêu thích và đã lưu trữ. Có thể kết hợp tab với bộ lọc. |
| R40 | Tạo khóa | Bắt buộc tên và danh mục. Mặc định Private. Tùy chọn ảnh bìa, mô tả ngắn và chi tiết, trình độ, kỹ năng, điểm đầu vào và mục tiêu, thời gian hoàn thành dự kiến, giảng viên hoặc nguồn, tags. Bỏ trường ngôn ngữ giảng dạy. Tự tính số bài, tổng thời lượng video và tiến độ khi có dữ liệu. |
| R41 | Phân loại | Lọc đa chiều theo chứng chỉ, kỹ năng, trình độ, mục tiêu, danh mục cá nhân và tags. Một khóa có thể thuộc nhiều nhóm. |
| R42 | Sắp xếp | Chỉ chủ khóa được sắp xếp lại chương, bài và hoạt động, kể cả chuyển bài giữa các chương. Editor và Contributor không có quyền này. FE chỉ hiện điều khiển sắp xếp cho chủ khóa. BE kiểm tra quyền khi thay đổi thứ tự. |
| R43 | Hoạt động | Hỗ trợ đủ 17 loại theo danh sách dưới đây. |
| R44 | Trình học | Mặc định nội dung chính bên trái, danh sách bài bên phải. Cho phép đổi bố cục và ghi nhớ lựa chọn theo người dùng. |
| R45 | Split View | Video kết hợp PDF, ghi chú, transcript hoặc bài tập. Audio kết hợp PDF hoặc transcript. PDF kết hợp ghi chú hoặc từ điển. Cho chọn hai tài nguyên trong cùng bài và kéo thanh phân cách để đổi kích thước. |
| R46 | Video | Tự lưu và tiếp tục vị trí xem, tua 5 hoặc 10 giây, tốc độ theo YouTube, lặp A–B, đánh dấu và ghi chú theo mốc thời gian, tự chuyển video tiếp theo, bật/tắt tự phát, phím tắt, toàn màn hình, transcript đồng bộ và mốc quan trọng khi có dữ liệu. Báo lỗi video bị xóa hoặc không cho nhúng. |
| R47 | PDF | Thu phóng, vừa chiều rộng hoặc trang, xoay, nhảy trang, tìm kiếm khi có lớp chữ, ảnh thu nhỏ, nhớ trang, highlight, ghi chú đoạn văn, bookmark, chọn từ để tra và thêm vào Flashcard, toàn màn hình, chế độ đêm. Chỉ cho tải khi có quyền. |
| R48 | Hoàn thành bài | Chủ khóa cấu hình hoạt động bắt buộc và việc cho phép tự đánh dấu hoàn thành. Hỗ trợ điều kiện tỷ lệ xem video và điểm Quiz tối thiểu. Hoạt động tùy chọn vẫn mở. Không cố định ngưỡng từ ví dụ. |
| R49 | Tiến độ | Tiến độ khóa tính theo số bài hoàn thành chia tổng số bài. Trong từng bài, hiển thị riêng số hoạt động hoàn thành trên tổng hoạt động. |
| R50 | Cập nhật khóa | Giữ lịch sử hoàn thành lần đầu và tính lại tiến độ hiện tại. Ví dụ khi thêm hai bài vào khóa đã hoàn thành 48/48, hiển thị 48/50 (96%) và giữ mốc hoàn thành cũ. |
| R51 | Thảo luận | Không triển khai bình luận, trả lời hoặc thảo luận trong bài học. Ghi chú cá nhân vẫn áp dụng R34. |
| R52 | Học lại | Học lại hoạt động, bài, chương hoặc cả khóa. Học lại từ đầu tạo lượt mới, bảo toàn lịch sử, cho phép xem và so sánh kết quả giữa các lượt. |
| R53 | Đánh dấu | Yêu thích khóa, lưu bài xem sau, đánh dấu bài cần ôn, mốc video, trang PDF và đoạn audio khó nghe. Hỗ trợ nhãn tùy chỉnh và trang tổng hợp các mục đã đánh dấu. |

### Danh mục hoạt động R43

- ACT01 Video YouTube, ACT02 Audio, ACT03 PDF, ACT04 Hình ảnh, ACT05 Văn bản định dạng, ACT06 Link ngoài.
- ACT07 Quiz, ACT08 Flashcard, ACT09 Nghe chép chính tả, ACT10 Shadowing, ACT11 Speaking ghi âm, ACT12 Writing.
- ACT13 Bài tự luận hoặc nộp file, ACT14 Exam hoặc Mini Test, ACT15 Điền từ, ACT16 Nối từ hoặc câu, ACT17 Sắp xếp câu.

### Còn mở trước khi viết contract

- Câu 5.4 xác nhận quyền sắp xếp. Các thao tác khác như nhân bản, chuyển giữa khóa, thao tác hàng loạt, thu gọn, xem trước, tự lưu và hoàn tác chưa được duyệt riêng.
- Cần xác định mẫu số tiến độ với bài chưa xuất bản, khóa trống và hoạt động tùy chọn. Cần phân biệt tự đánh dấu với điều kiện bắt buộc khi cả hai được bật.

## 11. Vòng 06 — Khóa 48 ngày lấy gốc và mẫu khóa theo ngày

Ngày 19/12/2026. Câu 6.1 đã xác minh cấu trúc ngày. Câu 6.2 đã kiểm kê đủ 48 thư mục ngày và 15 thư mục audio.

| ID | Chức năng | Quyết định |
| --- | --- | --- |
| R54 | Lộ trình | Mặc định lưới ngày, chuyển được sang danh sách hoặc Timeline. Lấy số ngày và giai đoạn từ dữ liệu. |
| R55 | Nhịp học | Gợi ý mỗi ngày một bài. Người học có thể học nhiều bài mỗi ngày và mở bất kỳ ngày nào được phép xem. |
| R56 | Kế hoạch | Có thể bỏ qua hoặc chọn ngày bắt đầu, số bài mỗi ngày, ngày học trong tuần và giờ học. Ước tính thời gian hoàn thành, cho chỉnh sửa và đồng bộ với Study Planner. |
| R57 | Checklist dùng chung | Hiện từng hoạt động, bắt buộc hay tùy chọn, thời lượng dự kiến và thực tế. Tự đánh dấu theo điều kiện hoàn thành, cho mở lại. Áp dụng cho cả khóa khác. |
| R58 | Ôn tập | Lên lịch ôn cách quãng cho Flashcard và câu sai, cho chỉnh lịch. Người học tự đánh dấu bài cần ôn. |
| R59 | Kiểm tra | Chủ khóa chọn vị trí bài kiểm tra. Chỉ tự tạo đề khi ngân hàng có đủ câu đã phân loại thuộc nội dung đã học. |
| R60 | Học sau gián đoạn | Tiếp tục từ bài kế tiếp, đề xuất ôn bài gần nhất, điều chỉnh ngày hoàn thành dự kiến và cho chọn học bù. |
| R61 | Tổng kết | Hiện tiến độ, thời gian, số từ, tỷ lệ đúng, câu cần ôn, biểu đồ tiến bộ, danh sách bài cần ôn, câu sai và từ đã học. So sánh đầu vào và cuối khóa khi có dữ liệu. Cho xem thống kê, ôn, học lại và xem gợi ý khóa tiếp theo. |
| R62 | Mẫu khóa | Dùng chung cấu trúc và nghiệp vụ, thay đổi bố cục, mặc định và cách trình bày tiến trình theo mẫu. Hỗ trợ Standard Course, Day-based Course, Skill-based Course, Practice Course, Exam Preparation, Vocabulary Course và Custom Course. |

R56 xác nhận phần lập kế hoạch và đồng bộ lịch cho khóa học. R57 xác nhận thời gian thực tế trên checklist. Các chi tiết khác của đề xuất vòng 04 vẫn chờ duyệt.

### Đối chiếu Google Sheets ngày 19/12/2026 — quan sát nguồn, chưa chốt contract

- Tab TOEIC 2026 4KN là mục lục. Khóa 48 ngày là phần bổ trợ cho người cần ôn nền tảng. Không dùng làm điều kiện mở khóa TOEIC.
- KHÓA 48 NGÀY LẤY GỐC có 48 dòng liên tiếp ở A3:C50, mỗi dòng tương ứng một ngày. A là tên bài, B hiển thị nhãn liên kết, C trống trong 48 dòng này. B3:B50 dẫn đến 48 thư mục Drive riêng biệt, đã kiểm tra đủ. Không có dòng phân chương xen giữa.
- TOEIC NGHE - ĐỌC có các cột STT, nội dung, file đề, bài giảng và file nghe. TOEIC NÓI - VIẾT có hàng phân nhóm và STT bắt đầu lại. C7 và D7 lần lượt dẫn tới thư mục Drive và YouTube.
- BỔ TRỢ KĨ NĂNG NGHE, LUYỆN ĐỀ và TỪ VỰNG FLASH CARD đều có liên kết mẫu đến thư mục Drive. Tên hiển thị có đuôi PDF chưa đủ để kết luận đích là một file.
- Đề xuất xem trước theo từng tab, đọc hyperlink bên dưới nhãn, phân biệt tiêu đề nhóm, bài học, thư mục và file. Nếu chưa liệt kê được thư mục, giữ liên kết và đánh dấu cần kiểm tra. Không tự sinh hoạt động từ tên cột trống hoặc nhân bản khóa từ tab mục lục.

### Kiểm kê toàn khóa 48 ngày

- Mỗi ngày có 3 PDF và 1 video MP4 trên Drive. Các ngày 29–34, 39–44 và 46–48 còn có thư mục FILE NGHE thi online với 2–6 MP3 mỗi ngày.
- Tổng 144 PDF và 63 MP3 (362.476.638 byte) được phép tải với tài khoản kết nối. Cả 48 MP4 đều bị giới hạn tải. Liên kết video yêu cầu quyền xem Drive. Không tự động đăng lại học liệu.
- Thư mục cục bộ Data khóa 48 ngày dùng cho đối chiếu và nhập liệu. Không đưa học liệu, shortcut hay danh mục có URL vào git hoặc thư mục public của FE. Nội dung đề và thứ tự ghép audio với câu hỏi chưa được xác minh.

### Day 01 — Đối chiếu thư mục Drive tại B3

- Đã xác nhận thư mục bài thể khẳng định và phủ định của động từ to be có 4 file ở cấp đầu. Một video MP4 (138.537.188 byte) và ba PDF (tổng 5.775.793 byte). Theo tên file, ba PDF tương ứng tài liệu Unit 1, đề thi online và đáp án. Chưa kiểm tra nội dung PDF hoặc khả năng trích xuất câu hỏi.
- Drive báo tài khoản kết nối không được tải video, được tải ba PDF. Không thấy MP3 hay tệp liên kết YouTube riêng trong thư mục này.
- Đề xuất chờ duyệt cho ACT01 và R46. Nhận diện nguồn video Drive riêng với YouTube. Trước mắt mở bằng Drive theo quyền của từng người học, không tự sao chép lên R2. Chưa kiểm thử nhúng, lưu vị trí hay ghi nhận tỷ lệ xem. Nếu chỉ mở ngoài, cho chủ khóa cấu hình xác nhận thủ công theo R48. Quyền Shared trên web không tự cấp quyền Drive.

## 12. Phạm vi hiện tại và cách cập nhật

Dùng R01–R62 làm cơ sở thiết kế. Các màn hình minh họa ở mục 5 và gợi ý 4.4–4.15 chỉ là tài liệu tham khảo, chưa được duyệt toàn bộ cho MVP.

Bước tiếp theo là duyệt bản v1.0.0 cùng bảng ánh xạ thao tác. Client TypeScript nằm tại contracts/client.ts và contracts/schema.d.ts. Ghi riêng những quyết định còn thiếu ảnh hưởng đến dữ liệu hoặc phân quyền. Khi có thay đổi, cập nhật yêu cầu liên quan, đối chiếu contract rồi đồng bộ FE và BE. Gemini chỉ triển khai UI sau khi contract được duyệt.

Khi cập nhật tài liệu, giữ nguyên ID của yêu cầu đã xác nhận. Ghi rõ quyết định mới, ngày cập nhật và những phần còn mở. Không chuyển đề xuất thành yêu cầu chỉ vì đã xuất hiện trong ví dụ.