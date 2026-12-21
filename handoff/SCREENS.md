# Bản đồ màn hình · 4Skill For Life

## Nguyên tắc xuyên suốt

Desktop trước, kiểm tra 1366×768 và 1440×900. Ở cửa sổ hẹp, thu gọn điều hướng và chuyển hai vùng học sang tab, giữ vị trí phát và bản nháp. Dùng tiếng Việt tự nhiên, giữ thuật ngữ TOEIC. Thanh bên gồm Tổng quan, Khóa học, Luyện đề, Flashcard, Lịch học, Đã đánh dấu và Kho tài liệu. Tài khoản mở hồ sơ, cài đặt và quản trị theo vai trò. Dùng bố cục tập trung khi học hoặc làm đề. Study4 gợi ý cách chuyển câu, Quizlet gợi ý thao tác lật thẻ, YouPass gợi ý cách xem phản hồi. Thiết kế nhận diện riêng.

Mỗi trang có skeleton, dữ liệu trống với hành động phù hợp, lỗi có thử lại và trạng thái mất quyền. 401 quay về đăng nhập rồi trở lại đường dẫn ban đầu. 403 đóng tài nguyên và dừng phát. 422 đưa focus về trường lỗi. 409 giữ dữ liệu đã nhập để sửa. Nút có nhãn truy cập, focus rõ, dùng bàn phím được. Kết hợp chữ hoặc biểu tượng với màu để phân biệt tiến độ. Tên dài cho phép xem đầy đủ. Dùng dữ liệu API cho tên, số lượng, thứ tự và quyền.

## Đợt 1 · Vào học được từ Dashboard

| Route FE đề xuất | Nội dung và hành động | operationId |
|---|---|---|
| / | Đặt Tiếp tục học lên đầu, hiển thị W05 và W08 theo mẫu. Khi trống cho chọn khóa. Bố cục có thể thay đổi theo người dùng. | getDashboard, getPreferences, savePreferences |
| /courses | Tìm theo tên, lọc tab và kỹ năng, hiển thị tác giả, số bài hoàn thành và trạng thái chia sẻ. Dùng dữ liệu minh họa sáu khóa. | listCourses, setFlags |
| /courses/:courseId | Hiển thị mục lục theo chương hoặc lưới ngày theo template. Cho mở bài bất kỳ, hiển thị tiến độ và nút tiếp tục. | getOutline, getPlan, savePlan |
| /lessons/:lessonId | Vùng chính bên trái, mục lục và checklist bên phải. Chọn tài nguyên, bật Split View, đổi độ rộng, ghi chú và quay lại bài. | getLesson, getOutline, startRun, requestAccess, saveProgress, createMark |

**Kịch bản nghiệm thu**

- Bấm W05 vào Day 01. Khi mở trực tiếp trang bài học, lấy courseId từ getLesson để dựng mục lục. runId null thì bắt đầu lượt khi người dùng chọn học. Video Drive có nút mở ngoài và hướng dẫn khi cần quyền Google. Chọn từng PDF trong ba tài liệu, phân biệt đáp án với đề.
- Vào TOEIC Nghe – Đọc, mở Part 1, đặt PDF cạnh audio. Chuyển Track 2 → Track 10 giữ nguyên trang PDF. Chỉ một audio phát tại một thời điểm. Mẫu chưa có media thật thì báo chế độ mô phỏng và cho thử tương tác bằng điều khiển giả.
- Mô phỏng danh sách trống, lỗi 403 khi đang học và link media hết hạn. Mở lại bài từ lịch sử trình duyệt. So sánh quyền chủ khóa với Viewer. Chỉ chủ khóa thấy thao tác đổi thứ tự.
- Khóa 48 ngày trong fixture chỉ minh họa một ngày. Số ô luôn lấy từ dữ liệu. Phần trăm null hiển thị chưa có dữ liệu, 0 là chưa hoàn thành bài nào.

## Đợt 2 · Luyện tập và ôn

| Route | Trải nghiệm cần hoàn thành | operationId |
|---|---|---|
| /practice và /attempts/:id | Chọn ACT14 hoặc ACT07 trong bài. Bên trái nhóm đoạn văn, ảnh và audio, bên phải câu hỏi và bảng chuyển câu. Phân biệt câu đang chọn, đã trả lời, chưa trả lời. | getOutline, getLesson, startAttempt, getAttempt, saveAnswers |
| /attempts/:id/result | Xác nhận số câu còn trống trước khi nộp, khóa nút khi đang gửi. Hiện đáp án, lựa chọn và giải thích khi BE cho phép. | submitAttempt, getResult, listAttempts |
| /flashcards/:activityId | Lật thẻ bằng Space, tự đánh giá bốn mức, nghe khi có audio, hiển thị số thẻ còn lại và lịch ôn. | listCards, personalCards, addCard, rateCard, listReviews |
| /lessons/:lessonId | ACT09 cho nghe lại từng đoạn và nhập bản nháp. ACT11 xin quyền mic khi bấm ghi, nghe lại và ghi lại. ACT12 giữ đề cạnh trình soạn và trạng thái lưu. | getLesson, preparePrivateUpload, finishUpload, saveAnswers |
| /planner, /marks, /courses/:courseId/stats | Chọn ngày học, xem lịch, về đúng mốc ghi chú, so sánh lượt học và mở câu sai. | getPlanner, savePlan, listMarks, listRuns, courseStats |

Dùng một đoạn văn chung cho hai câu Part 7 trong mock. Thử trường hợp deadline null, mất mạng khi lưu và nộp lại. Dữ liệu chữa bài chỉ nạp sau khi nộp. Trường hợp điểm null hiển thị chưa có điểm. Với PDF thiếu câu hỏi có cấu trúc, mở trình đọc. Khi học viên từ chối micro, giữ đề và cho thử cấp quyền lại.

## Đợt 3 · Tài khoản và quản lý

| Route | Trải nghiệm cần hoàn thành | operationId |
|---|---|---|
| /login, /register, /reset, /settings | Một ô email hoặc username, mã mời, ghi nhớ đăng nhập, đặt lại mật khẩu, bỏ qua onboarding, sửa hồ sơ. | login, register, forgotPassword, resetPassword, changePassword, updateProfile |
| /courses/:courseId/edit | Tạo khóa private, cây bốn cấp, biên soạn bài và hoạt động. Cho sắp xếp bằng kéo hoặc bàn phím theo quyền. | createCourse, createChapter, createLesson, createActivity, moveItem, savePaper, saveDeck |
| /courses/:courseId/sharing | Tách phạm vi khóa khỏi trạng thái xuất bản bài. Chọn người nhận, quyền bổ sung, thu hồi hoặc sao chép khi được phép. | setVisibility, listGrants, setGrant, revokeGrant, duplicateCourse |
| /library và /trash | Chọn khóa, breadcrumb, dung lượng, upload nhiều file hoặc thư mục, đổi tên hiển thị từng file, khôi phục trong 15 ngày. | browseLibrary, getUsage, prepareUpload, finishUpload, listTrash, restoreItem |
| /courses/:courseId/import | Xem trước từng dòng, sửa lỗi, lưu sau khi xác nhận. | previewImport, getPreview, commitImport |
| /admin | Mã mời, lượt dùng, thống kê tài khoản. Truy cập riêng tư yêu cầu ticket và lý do. | listInvites, createInvite, disableInvite, listUsers, getUserStats, inspectResource, listIncidents |

Thử hai file cùng tên ở hai thư mục con, đổi tên một file và giữ originalName. Với nearLimit, chọn file 5 MB để hiển thị thiếu dung lượng cá nhân. Cho thử lại riêng file lỗi. Kiểm tra Viewer, Contributor, Editor, chủ khóa và Admin bằng các phiên giả khác nhau.

## Điểm cần phối hợp với BE

API v1 chưa có endpoint danh sách toàn cục riêng cho đề và bộ thẻ. Dùng ngữ cảnh khóa và bài cho đợt đầu. Trước khi cần tìm kiếm toàn hệ thống, đề xuất bổ sung contract. Ghép câu với audio, chấm Speaking/Writing, dịch từ và nội dung tách từ PDF cần dữ liệu xác thực. Ghi lại giới hạn tại màn hình liên quan trong báo cáo bàn giao.
