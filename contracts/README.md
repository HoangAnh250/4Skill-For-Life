# 4Skill For Life · API v1.0.0 · 21/12/2026

Bản bàn giao cho Gemini và ASP.NET Core. Chủ dự án duyệt nghiệp vụ theo mục 6 của GEMINI.md. OpenAPI 3.1 trong [openapi.yaml](openapi.yaml) quy định dữ liệu trao đổi. Bảng cuối trang tra cứu theo operationId. Các lựa chọn kỹ thuật và quy tắc mặc định dưới đây do Codex đề xuất cho v1.

## Dùng với React + Vite

Dùng openapi-fetch làm dependency FE. Import createLearningClient từ contracts/client.ts. schema.d.ts do openapi-typescript sinh. Gọi API cùng origin qua proxy /api/v1. Dùng đường dẫn tương đối theo bảng, thay biến qua params.path. Ví dụ trong component tải thư viện

```ts
const api = createLearningClient()
const { data, error, response } = await api.GET("/courses", {
  params: { query: { tab: "learning" } }
})
if (error) throw new Error(error.message)
const courses = data ?? []
```

Từ thư mục contracts, sau khi cài công cụ tương ứng

```sh
npx @redocly/cli lint openapi.yaml --extends recommended
npx openapi-typescript openapi.yaml -o schema.d.ts
npx @stoplight/prism-cli mock openapi.yaml -h 127.0.0.1 -p 4010
```

Mock dùng createLearningClient("http://127.0.0.1:4010") qua môi trường dev hoặc proxy bỏ tiền tố /api/v1. Khi mock yêu cầu cookie, dùng proxy dev gắn cookie giả __Host-4sfl=sample riêng cho Prism. GET /courses hỗ trợ header Prefer với example=available, example=empty hoặc code=403. Theo ví dụ có dữ liệu, mở getOutline rồi getLesson để dựng Day 01. URL example.org là minh họa. Prism trả mẫu tĩnh, dùng state giả trong lớp mock để mô phỏng ghi rồi đọc lại.

## Màn hình và luồng chính

| Màn hình | Gọi theo thứ tự | Khi thiếu dữ liệu |
|---|---|---|
| Khởi động, đăng nhập, onboarding | getProfile → login hoặc register → updateProfile → getDashboard | 401 mở đăng nhập. Cho bỏ qua onboarding. forgotPassword luôn trả 204 với email hợp lệ về cú pháp. |
| Dashboard, lộ trình | getPreferences → getDashboard → listRoadmaps → createRoadmap hoặc editRoadmap | W05 trống thì mở thư viện. Hiển thị widget theo thứ tự preferences. Lưu đủ 17 mã duy nhất. |
| Thư viện và khóa theo ngày | listCourses → getOutline → getLesson → startRun khi bắt đầu học | Thư viện rỗng gợi ý tạo khóa. Lưới lấy day từ bài, chương làm giai đoạn. Cho đổi ngày bất kỳ. |
| Trình học và Split View | getLesson → requestAccess cho từng asset → saveProgress → getOutline | Chọn hai tài nguyên cùng bài. Drive video mở ngoài. Khi YouTube chặn nhúng, cho mở video bằng youtubeId. |
| Biên soạn và nhập liệu | createCourse → createChapter → createLesson → createActivity → editLesson | Bài mới gửi unpublished. Duyệt từng dòng previewImport → getPreview → commitImport. Cho sửa lỗi trước khi lưu. |
| Kho tài liệu | browseLibrary → getUsage → prepareUpload → PUT file → finishUpload → createActivity | Đổi tên từng file trước khi gửi. Báo thành công hoặc lỗi theo từng file. Cho thử lại file lỗi. |
| Đề, Speaking, Writing | startAttempt → saveAnswers → submitAttempt → getResult | Dùng getAttempt để tiếp tục. Điểm null hiển thị chưa có điểm. Nếu chỉ có PDF thì dùng trình đọc. |
| Từ vựng và ôn | listCards hoặc personalCards → rateCard → listReviews → rescheduleReview | Danh sách trống hiển thị đã ôn xong. addCard lưu vào sổ cá nhân thuộc khóa. |
| Kế hoạch và tổng kết | getPlan → savePlan → getPlanner → courseStats → listRuns | 404 kế hoạch cho phép bỏ qua. So sánh hai lượt bằng hai lần courseStats theo runId. |
| Chia sẻ và quản trị | setGrant → setVisibility → listGrants, listInvites, listUsers → getUserStats | Khi bị thu hồi quyền, đóng nội dung và xóa cache tài nguyên. Giữ lịch sử cá nhân. |

## Quy ước chung và quyền

- JSON camelCase. ID dạng UUID. Mốc thời gian UTC ISO 8601, ngày YYYY-MM-DD, giờ HH:mm theo timeZone IANA, thứ Hai = 1 đến Chủ nhật = 7. PUT thay toàn bộ phần được phép ghi. Bỏ trường tùy chọn để về mặc định, null biểu thị chưa có giá trị nếu schema cho phép. Danh sách v1 trả toàn bộ kết quả được phép, rỗng trả []. Nhiều bộ lọc kết hợp AND.
- Đăng ký cần inviteCode hợp lệ, trừ lượt và tạo tài khoản trong một giao dịch. Register và login đặt cookie __Host-4sfl dạng HttpOnly, Secure, SameSite=Lax, Path=/, host only. remember=false dùng cookie phiên, true tối đa 30 ngày. BE kiểm tra Origin cùng miền trên thao tác ghi, chỉ nhận JSON khi có body. Logout hủy phiên. Reset qua email dùng token một lần. Đổi hoặc đặt lại mật khẩu thu hồi các phiên và yêu cầu đăng nhập lại.
- member là thành viên đăng nhập, self là dữ liệu của chính người học. admin quản lý hệ thống. Chủ khóa có mọi quyền khóa. Editor sửa nội dung, Contributor thêm file và thư mục. Cả hai có quyền xem. Download và Duplicate là quyền bổ sung cần quyền xem. setGrant thay danh sách quyền của một người theo email hoặc username. Chỉ chủ khóa chia sẻ, đổi thứ tự hoặc chuyển bài. Move.index tính từ 0 trong danh sách đích sau khi lấy mục ra.
- Private chỉ chủ khóa. Shared mở cho người được cấp quyền. Public mở quyền xem cho mọi thành viên. Người học chỉ thấy published. Editor và chủ khóa được đọc bản nháp, đề và đáp án để biên soạn. Mọi truy cập theo ID kiểm tra lại quyền và quan hệ với khóa ở BE. Quyền học tập cá nhân độc lập với quyền biên soạn. Admin mở nội dung riêng qua inspectResource có ticket và lý do, ghi nhật ký trước khi trả dữ liệu.
- Duplicate tạo khóa Private độc lập, sao chép nội dung được phép học, bỏ quyền cũ và lịch sử cá nhân. Tính dung lượng bản sao cho người sao chép theo file duy nhất trong bản sao. Thiếu hạn mức trả 409 và hủy toàn bộ giao dịch. Nội dung xóa vào thùng rác của chủ sở hữu 15 ngày, tính dung lượng đến khi xóa vĩnh viễn. Hết hạn trả 410.
- Problem gồm code, message, traceId và errors theo field. 401 yêu cầu đăng nhập, 403 thiếu quyền, 404 tài nguyên ẩn hoặc thiếu, 409 xung đột gồm QUOTA_EXCEEDED, INSUFFICIENT_QUESTIONS, ALREADY_SUBMITTED, 410 hết hạn, 413 quá lớn, 422 lỗi trường, 429 chờ rồi thử lại. Giữ dữ liệu form khi lỗi. Sau lỗi mạng với POST tạo mới, đọc lại danh sách trước khi gửi lại.

## File và nguồn phát

- PostgreSQL giữ metadata. PDF và audio có sẵn trên Drive dùng assetId do BE ánh xạ tới file đích. File người dùng đưa lên R2 private. Drive video dùng ACT01 với kind driveVideo và url, mở bằng tài khoản Google có quyền. YouTube dùng youtubeId. Link ngoài dùng url. Mảng resources giữ thứ tự và hỗ trợ nhiều file cùng loại. Trường text chứa văn bản hoặc Markdown đã lọc HTML nguy hiểm. Cues theo mili giây.
- Mỗi file có originalName, displayName và relativePath gồm tên gốc. folderId là thư mục gốc đích hoặc null. BE tái tạo thư mục con trong đường dẫn tương đối, từ chối đường dẫn tuyệt đối và .. . Với file cá nhân dùng preparePrivateUpload và folderId null. BE giữ chỗ theo bytes cho uploader và hệ thống, giới hạn lần lượt 1.000.000.000 và 9.000.000.000 byte đối với file do ứng dụng lưu. Học liệu tham chiếu Drive ngoài kho R2 miễn tính quota.
- PUT bytes trực tiếp tới putUrl với Content-Type bằng contentType và credentials omit. finishUpload xác minh kích thước, loại và chủ phiên, gọi lại trả cùng asset. Phiên hết hạn giải phóng chỗ giữ. requestAccess kiểm tra quyền xem tài nguyên đã xuất bản hoặc quyền quản lý tương ứng. Download cần quyền tải. Tài sản cá nhân chỉ chủ dữ liệu mở theo luồng thường. Stream hỗ trợ Range. URL tạm hết hạn xin lại một lần, khôi phục trang hoặc vị trí. External mở tab mới theo quyền nhà cung cấp. Tránh lưu URL tạm vào cache bền vững.
- Import CSV, XLSX hoặc PDF dùng assetId. Danh sách YouTube hoặc playlist dùng links. BE trả preview theo lessonId, chờ ready và kiểm tra lại từng dòng trước khi commit một lần. Dòng question tạo bài tập, dòng url tạo video hoặc liên kết. Tệp ZIP, shortcut và dòng thiếu nguồn chưa tạo hoạt động học.

## Tiến độ và làm bài

- Khóa mới mặc định private và standard. Tính tiến độ khóa theo bài published, 0 bài trả percent null. Bài tính done/total theo tất cả hoạt động. Hoàn thành bài khi có ít nhất một hoạt động bắt buộc và đã đạt tất cả, hoặc người học xác nhận khi allowManual bật và đã đạt mọi ngưỡng điểm hoặc tỷ lệ xem bắt buộc. Khi toàn hoạt động tùy chọn và tắt thủ công, hoàn thành khi làm hết danh sách có ít nhất một hoạt động. Chặn xuất bản bài trống. Giữ firstCompletedAt qua các lần thay đổi.
- startRun với targetId là khóa cho lượt đầu, các lượt học lại chọn phạm vi. Mỗi lượt có lịch sử riêng. saveProgress gửi eventId duy nhất cho mỗi lần ghi, gửi lại cùng ID khi mất mạng. elapsedSeconds là phần tăng thêm tối đa 120 giây, watched là các đoạn thực xem, tính hợp các khoảng để tránh cộng lặp. page bắt đầu từ 1. Chỉ dùng minWatchPercent cho nguồn theo dõi được. BE kiểm tra điều kiện complete, reopen tính lại tiến độ. Kế hoạch cập nhật planner theo weekdays và catchUp.
- Paper phục vụ tác giả. Attempt chỉ mang câu hỏi và câu trả lời của người làm. startAttempt tiếp tục lượt active của cùng run và hoạt động. Đóng băng đề theo lượt. saveAnswers gửi toàn bộ bản nháp, tuần tự hóa lượt ghi phía FE. deadline do BE quyết định, hết hạn chốt bản nháp cuối. submitAttempt chốt nguyên tử, gửi lại cùng dữ liệu trả cùng kết quả. Chỉ mở getResult sau khi chốt. Tự chấm câu khách quan theo phần trăm, câu tự luận hoặc ghi âm có thể chưa có điểm. Dữ liệu nộp file lấy assetId từ preparePrivateUpload và finishUpload. generatePaper dùng câu đã phân loại trong nội dung đã học của người gọi, thiếu câu trả 409. Sai câu hoặc đánh giá thẻ cập nhật lịch ôn cá nhân.
- Việc ánh xạ nguồn Drive thật, trích đề từ PDF, chấm Nói–Viết và thuật toán gợi ý cần triển khai ở BE. Mock chỉ minh họa giao tiếp. Bổ trợ nghe và Luyện đề có thể bổ sung tài liệu sau. Không đưa file thật hoặc link riêng vào FE public.

## Đối chiếu thao tác

| Nhóm | operationId | HTTP | Body | Kết quả | Quyền |
|---|---|---|---|---|---|
| Account | `register` | POST `/auth/register` | Register | Profile | anonymous |
| Account | `login` | POST `/auth/login` | Login | Profile | anonymous |
| Account | `logout` | POST `/auth/logout` | - | - | member |
| Account | `forgotPassword` | POST `/auth/forgot` | Forgot | - | anonymous |
| Account | `resetPassword` | POST `/auth/reset` | Reset | - | anonymous |
| Account | `changePassword` | POST `/auth/password` | Change | - | member |
| Account | `getProfile` | GET `/me` | - | Profile | self |
| Account | `updateProfile` | PUT `/me` | ProfileInput | Profile | self |
| Account | `getUsage` | GET `/me/storage` | - | Usage | self |
| Admin | `listInvites` | GET `/admin/invites` | - | Invite[] | admin |
| Admin | `createInvite` | POST `/admin/invites` | InviteInput | Invite | admin |
| Admin | `disableInvite` | DELETE `/admin/invites/{id}` | - | - | admin |
| Admin | `listUsers` | GET `/admin/users` | - | AdminUser[] | admin |
| Admin | `getUserStats` | GET `/admin/users/{id}/stats` | - | AdminStats | admin |
| Admin | `inspectResource` | POST `/admin/users/{id}/inspections` | IncidentInput | Inspection | admin |
| Admin | `listIncidents` | GET `/admin/incidents` | - | Incident[] | admin |
| Courses | `listCourses` | GET `/courses` | - | Course[] | member |
| Courses | `createCourse` | POST `/courses` | CourseInput | Course | member |
| Courses | `getOutline` | GET `/courses/{courseId}` | - | Outline | viewer |
| Courses | `editCourse` | PUT `/courses/{courseId}` | CourseInput | Course | owner |
| Courses | `setVisibility` | PUT `/courses/{courseId}/visibility` | Scope | Course | owner |
| Courses | `setFlags` | PUT `/courses/{courseId}/flags` | Flags | Course | viewer |
| Courses | `listGrants` | GET `/courses/{courseId}/grants` | - | Grant[] | owner |
| Courses | `setGrant` | PUT `/courses/{courseId}/grants` | GrantInput | Grant | owner |
| Courses | `revokeGrant` | DELETE `/courses/{courseId}/grants/{userId}` | - | - | owner |
| Courses | `duplicateCourse` | POST `/courses/{courseId}/copies` | - | Course | duplicate |
| Courses | `moveItem` | PUT `/courses/{courseId}/order` | Move | - | owner |
| Courses | `createChapter` | POST `/courses/{courseId}/chapters` | ChapterInput | Chapter | editor |
| Courses | `editChapter` | PUT `/chapters/{id}` | ChapterInput | Chapter | editor |
| Courses | `createLesson` | POST `/chapters/{id}/lessons` | LessonInput | Lesson | editor |
| Courses | `getLesson` | GET `/lessons/{id}` | - | Lesson | viewer |
| Courses | `editLesson` | PUT `/lessons/{id}` | LessonInput | Lesson | editor |
| Courses | `createActivity` | POST `/lessons/{id}/activities` | ActivityInput | Activity | editor |
| Courses | `editActivity` | PUT `/activities/{id}` | ActivityInput | Activity | editor |
| Storage | `browseLibrary` | GET `/courses/{courseId}/library` | - | Library | editorOrContributor |
| Storage | `createFolder` | POST `/courses/{courseId}/folders` | FolderInput | Folder | editorOrContributor |
| Storage | `editFolder` | PUT `/folders/{id}` | FolderInput | Folder | editor |
| Storage | `prepareUpload` | POST `/courses/{courseId}/uploads` | UploadInput | Upload | editorOrContributor |
| Storage | `preparePrivateUpload` | POST `/me/uploads` | UploadInput | Upload | self |
| Storage | `finishUpload` | POST `/uploads/{id}/complete` | - | Asset | uploader |
| Storage | `editAsset` | PUT `/assets/{id}` | AssetInput | Asset | editor |
| Storage | `requestAccess` | POST `/assets/{id}/access` | AccessInput | Access | authorized |
| Storage | `deleteCourse` | DELETE `/courses/{courseId}` | - | - | owner |
| Storage | `deleteChapter` | DELETE `/chapters/{id}` | - | - | editor |
| Storage | `deleteLesson` | DELETE `/lessons/{id}` | - | - | editor |
| Storage | `deleteActivity` | DELETE `/activities/{id}` | - | - | editor |
| Storage | `deleteFolder` | DELETE `/folders/{id}` | - | - | editor |
| Storage | `deleteAsset` | DELETE `/assets/{id}` | - | - | editorOrPrivateOwner |
| Storage | `listTrash` | GET `/me/trash` | - | TrashItem[] | self |
| Storage | `restoreItem` | POST `/me/trash/{id}/restore` | - | - | self |
| Storage | `previewImport` | POST `/courses/{courseId}/imports` | ImportInput | Preview | editor |
| Storage | `getPreview` | GET `/imports/{id}` | - | Preview | editor |
| Storage | `commitImport` | POST `/imports/{id}/commit` | Commit | Activity[] | editor |
| Practice | `getAuthorPaper` | GET `/activities/{id}/paper` | - | Paper | editor |
| Practice | `savePaper` | PUT `/activities/{id}/paper` | Paper | Paper | editor |
| Practice | `generatePaper` | POST `/activities/{id}/generated-papers` | Generate | Paper | editor |
| Practice | `startAttempt` | POST `/activities/{id}/attempts` | Start | Attempt | viewer |
| Practice | `getAttempt` | GET `/attempts/{id}` | - | Attempt | self |
| Practice | `saveAnswers` | PUT `/attempts/{id}/answers` | Answers | Attempt | self |
| Practice | `submitAttempt` | POST `/attempts/{id}/submit` | Answers | Result | self |
| Practice | `getResult` | GET `/attempts/{id}/result` | - | Result | self |
| Practice | `listAttempts` | GET `/me/attempts` | - | AttemptSummary[] | self |
| Practice | `saveDeck` | PUT `/activities/{id}/deck` | Deck | Card[] | editor |
| Practice | `listCards` | GET `/activities/{id}/cards` | - | Card[] | viewer |
| Practice | `personalCards` | GET `/me/cards` | - | Card[] | self |
| Practice | `addCard` | POST `/me/cards` | PersonalCard | Card | self |
| Practice | `editCard` | PUT `/me/cards/{id}` | CardInput | Card | self |
| Practice | `deleteCard` | DELETE `/me/cards/{id}` | - | - | self |
| Practice | `rateCard` | POST `/cards/{id}/reviews` | ReviewInput | Review | self |
| Practice | `listReviews` | GET `/me/reviews` | - | Review[] | self |
| Practice | `rescheduleReview` | PUT `/me/reviews/{id}` | Schedule | Review | self |
| Learning | `startRun` | POST `/courses/{courseId}/runs` | RunInput | Run | viewer |
| Learning | `listRuns` | GET `/courses/{courseId}/runs` | - | Run[] | self |
| Learning | `saveProgress` | PUT `/activities/{id}/progress` | Checkpoint | Activity | self |
| Learning | `setLessonProgress` | PUT `/lessons/{id}/progress` | LessonAction | Lesson | self |
| Learning | `listMarks` | GET `/me/marks` | - | Mark[] | self |
| Learning | `createMark` | POST `/me/marks` | MarkInput | Mark | self |
| Learning | `updateMark` | PUT `/me/marks/{id}` | MarkInput | Mark | self |
| Learning | `deleteMark` | DELETE `/me/marks/{id}` | - | - | self |
| Learning | `getDashboard` | GET `/me/dashboard` | - | Tile[] | self |
| Learning | `getPreferences` | GET `/me/preferences` | - | Preferences | self |
| Learning | `savePreferences` | PUT `/me/preferences` | Preferences | Preferences | self |
| Learning | `getPlan` | GET `/courses/{courseId}/plan` | - | Plan | self |
| Learning | `savePlan` | PUT `/courses/{courseId}/plan` | PlanInput | Plan | self |
| Learning | `getPlanner` | GET `/me/planner` | - | Task[] | self |
| Learning | `listRoadmaps` | GET `/me/roadmaps` | - | Roadmap[] | self |
| Learning | `createRoadmap` | POST `/me/roadmaps` | RoadmapInput | Roadmap | self |
| Learning | `editRoadmap` | PUT `/me/roadmaps/{id}` | RoadmapInput | Roadmap | self |
| Learning | `createTemplate` | POST `/admin/roadmaps` | RoadmapInput | Roadmap | admin |
| Learning | `courseStats` | GET `/courses/{courseId}/stats` | - | Stats | self |
