# 4Skill For Life · Ghi chú tích hợp Frontend ↔ Backend & Đề xuất API Contract (Gửi Chủ dự án & Codex)

Cập nhật: 21/12/2026 · Đối chiếu trên **API Contract v1.0.0** ([contracts/openapi.yaml](../contracts/openapi.yaml), [contracts/README.md](../contracts/README.md)) và toàn bộ mã nguồn Frontend trong thư mục [FE/](../FE/).

---

## 1. Trạng thái tuân thủ API Contract v1.0.0

- **Không sửa đổi contract gốc**: `contracts/openapi.yaml`, `contracts/README.md` và kiểu sinh tự động `FE/src/api/schema.d.ts` được giữ nguyên 100% theo bản v1.0.0.
- **Tương thích hoàn toàn với BE v1.0.0**: Toàn bộ màn hình Đợt 1–3 cùng các nâng cấp UI/UX (phòng thi TOEIC 4 kỹ năng chuẩn ETS, Flashcard 3 chế độ + chọn gộp nhiều bộ từ Khóa học, phân tách nguồn Luyện đề, Split View Audio/PDF & Writing/PDF) đều đang gọi đúng các `operationId`, path, query và payload của v1.0.0.
- **Tách biệt lớp Mock và HTTP thật**:
  - Lớp dịch vụ tập trung tại [FE/src/api/service.ts](../FE/src/api/service.ts).
  - Mặc định dev chạy `mockService` (`VITE_API_MODE=mock`).
  - Khi BE ASP.NET Core sẵn sàng, chỉ cần bật `VITE_API_MODE=http` (trong `FE/.env.local`) và trỏ proxy `/api/v1` trong [FE/vite.config.ts](../FE/vite.config.ts) sang URL backend (ví dụ `http://localhost:5000`).

---

## 2. Quy ước dữ liệu Frontend đang kỳ vọng từ Backend (v1.0.0)

Để khi Codex triển khai dữ liệu thật và API trên ASP.NET Core mọi tính năng trên UI hoạt động khớp ngay lập tức mà **không cần đổi schema v1.0.0**, dưới đây là các quy ước FE đang đọc từ response:

### 2.1. Phòng làm đề TOEIC 4 kỹ năng (`getAttempt`, `saveAnswers`, `submitAttempt`, `getResult`)

Tham khảo thêm mô tả chi tiết bố cục ETS tại [updateformatPractice.md](../updateformatPractice.md).

| Hạng mục | Trường OpenAPI v1.0.0 | Quy ước dữ liệu FE đang xử lý |
| --- | --- | --- |
| **TOEIC Listening Part 1** | `Question.part = 1`, `resources` (`image` + `audio`), `options` (4 lựa chọn `A–D`) | Render 3 cột: Ảnh + Audio bên trái, 4 phương án ở giữa, bảng câu hỏi bên phải. Hỗ trợ bật chế độ *Thi thật (nghe 1 lần)*. |
| **TOEIC Listening Part 2** | `Question.part = 2`, `resources` (`audio`), `options` (**chỉ 3 lựa chọn `A, B, C`**) | Ẩn khung trái, hiện thanh audio gọn ngay trên 3 nút A–B–C. |
| **TOEIC Listening Part 3–4** | `Question.part = 3 \| 4`, `group` giống nhau cho cụm 3 câu, `resources` (`audio`), `passage` hoặc `image` (nếu có graphic) | Gom 3 câu chung `group` hiển thị cùng 1 lúc bên cạnh audio & bảng/biểu đồ. |
| **TOEIC Reading Part 5** | `Question.part = 5`, không có `passage` / `group` | Ẩn khung trái, hiển thị câu điền khuyết đơn rộng ở giữa. |
| **TOEIC Reading Part 6** | `Question.part = 6`, `group` chung cho cụm 4 câu, `passage` có đánh số chỗ trống `[7]`, `[8]`… | Hiển thị đoạn văn trái + cả cụm câu hỏi bên phải. |
| **TOEIC Reading Part 7** | `Question.part = 7`, `group` chung cho 2–5 câu. **Đoạn đôi / đoạn ba**: tách các văn bản trong `Question.passage` bằng dòng `\n---\n` | Khi `passage` có `\n---\n`, FE tự sinh tab **`Văn bản 1 / N`**, **`Văn bản 2 / N`**… để đọc gọn mà không phải cuộn quá dài. |
| **TOEIC Speaking (`ACT14`)** | `Question.type = "speaking"`, `part` bỏ trống, `tags` chứa `prep:<giây>` và `resp:<giây>` (VD: `["speaking", "q3-4", "prep:45", "resp:30"]`) | FE tách tab **`Speaking`**, chạy đồng hồ 2 pha `Chuẩn bị → Tự ghi âm`. Khi lưu, FE gọi `preparePrivateUpload(..., purpose="recording")` → `finishUpload` rồi gửi `Answer = { questionId, values: [], assetId }`. |
| **TOEIC Writing (`ACT14`)** | `Question.type = "writing"`, `part` bỏ trống, `tags` chứa `minWords:<số_từ>` (VD: `["writing", "q6-7", "minWords:80"]`) | FE tách tab **`Writing`**, hiện trình soạn thảo + bộ đếm từ so với `minWords`, gửi `Answer = { questionId, values: [text] }`. |
| **Chấm điểm & Chữa đề (`getResult`)** | `Result.scorePercent`, `Feedback.correct`, `Feedback.explanation` | Với câu Speaking / Writing chưa có điểm tự động: BE trả `correct: null` và (nếu đề chỉ toàn câu tự luận/ghi âm) `scorePercent: null`. FE hiển thị chính xác nhãn **`Chưa có điểm`**, hiện file ghi âm (`assetId`) / bài viết đã nộp (`values[0]`) và chỉ hiện khung giải thích khi `explanation` có giá trị. |

### 2.2. Phân loại Khóa học (`Course.template`) & Trải nghiệm chuyên biệt

| Giá trị `Course.template` | Hành vi đặc thù ở Frontend |
| --- | --- |
| `dayBased` | Bật bộ chuyển chế độ **Lưới ngày / Danh sách / Timeline** (lưu vào `Preferences.dayView`), nhóm ô ngày theo `LessonSummary.day`. |
| `vocabulary` | Khóa quản lý Flashcard theo **Chương (Chủ đề) → Bài (Bộ thẻ)**. Tại `/courses/:courseId`, FE hiển thị checkbox chọn từng bài / chọn cả chương rồi nhảy thẳng sang trình học Flashcard (`/flashcards/:activityId` hoặc `/flashcards/multi?decks=...`) mà không đi vòng qua trình xem Video/PDF. |
| `examPreparation` | Nhận diện là **Kho Luyện đề chuyên biệt**. Tại trang `/practice`, FE tách rõ tab **`Kho Luyện đề`** (`template === 'examPreparation'`) và **`Lấy từ khóa học`** (các `ACT14`/`ACT07` nằm trong các khóa kỹ năng khác) để người học không nhầm với tài liệu bài giảng. |
| `skillBased` / `practice` / `standard` | Hiển thị danh sách Chương → Bài chuẩn. Nếu bài chứa `ACT14`/`ACT07`, hiện song song 2 nút **`Tài liệu bài`** và **`Làm đề ngay`**. |

### 2.3. Trình học bài & Tự động Split View (`getLesson`, `requestAccess`)

- **Listening (Audio + PDF)**: Khi bài có cả `ACT02` (Audio) và `ACT03` (PDF), FE tự bật Split View với **Audio bên trái (36%)** và **PDF bên phải (64%)**; đổi track audio vẫn giữ nguyên trang PDF.
- **Speaking / Writing (PDF + Thực hành)**: Khi bài có cả `ACT03` (PDF) và `ACT11` (Speaking) hoặc `ACT12` (Writing), FE tự bật Split View với **PDF bên trái (46%)** và **khung thực hành bên phải (54%)**.
- **Tự nhận diện Preset của `ACT12` (Writing)**: Dựa trên từ khóa trong `activity.title` / `activity.text` (`essay` / `q8` / `opinion` → 30 phút, ~300 từ; `picture` / `q1–5` → 8 phút, ~20 từ; mặc định → Email Request Q6–7, 10 phút, ~100 từ).
- **Phát Media thật ở chế độ HTTP (`API_MODE === 'http'`) & yêu cầu phối hợp Backend**:
  - FE đã tách hoàn toàn nhánh `mock` khỏi nhánh `http` tại `ResourceViewer.tsx` (`AudioPlaylistPane`, `PdfViewerPane`) và `ExamAttemptPage.tsx` (`ExamAudioStimulus`, `ExamImageStimulus`):
    - **Audio**: Gọi `requestAccess(assetId, { action: 'view' })`, gán `access.url` vào thẻ `<audio>`, đồng bộ mốc phát theo `assetId` (`useMediaStore.positionsByAssetId`), và tự gọi lại `requestAccess` 1 lần khi media báo lỗi (hết hạn URL). **Phía BE cần hỗ trợ HTTP `Range` (`Accept-Ranges: bytes`, `206 Partial Content`)** để tua audio mượt trên trình duyệt.
    - **PDF**: Khi `API_MODE === 'http'`, render trực tiếp `<iframe src="${access.url}#page=${page}" />` kèm nút *Mở PDF ở tab mới* và *Tải xuống* (`action: 'download'`). **Phía BE/R2 cần trả `Content-Type: application/pdf` và `Content-Disposition: inline`** cho `action: 'view'` (và `attachment` cho `action: 'download'`), không chặn nhúng cùng origin (`X-Frame-Options` / `CSP frame-ancestors`).
    - **Ảnh đề thi (`ExamImageStimulus`)**: Gọi `requestAccess` lấy URL tạm và render thẻ `<img>` thật, tự xin lại URL 1 lần khi hết hạn.
  - **Đơn vị dung lượng R2 (`formatBytes`)**: FE dùng hệ thập phân SI (`1 GB = 1.000.000.000 bytes`, `1 MB = 1.000.000 bytes`) khớp với giới hạn `1.000.000.000` / `9.000.000.000` byte trong `contracts/README.md` và hiển thị phần trăm 1 chữ số thập phân (VD `99,6%`) khi còn dung lượng trống.
- **Hết hạn URL & Thu hồi quyền (`requestAccess`)**:
  - URL tạm của R2 hết hạn → FE gọi lại `requestAccess` 1 lần và giữ nguyên trang PDF / mốc phát.
  - Khi BE trả `403` → FE dừng toàn bộ audio đang phát ngay lập tức và hiển thị trạng thái thiếu quyền.
- **Tối ưu Mobile Responsive (`< 1024px`, vẫn giữ trọng tâm Desktop theo R04)**:
  - `AppShell`: Có thanh **Bottom Navigation Bar** cố định (5 tab chính: *Tổng quan · Khóa học · Luyện đề · Flashcard · Lịch học*) và hỗ trợ `safe-area-inset-bottom`.
  - `FlashcardStudyPage`: Hỗ trợ **vuốt trái/phải (touch swipe)** để chuyển thẻ, ẩn gợi ý phím tắt PC, tự động ẩn danh sách thuật ngữ khi ở chế độ kiểm tra (*Trắc nghiệm* / *Gõ chữ*).
  - `ExamAttemptPage`: Có thanh điều hướng đáy cố định (`Trước | Bảng câu (x/y) | Tiếp`) kèm **Bottom Sheet Bảng câu hỏi** gom theo từng Part/kỹ năng.
  - `LessonPlayerPage`: Tự tắt Split View chia đôi ngang trên `< 1024px` và thay bằng dải tab chuyển 1 chạm giữa từng hoạt động (*Audio nghe · Tài liệu PDF · Luyện Speaking/Writing · Checklist & Ghi chú*).
  - **Không phát sinh thay đổi API Contract**: Toàn bộ tối ưu mobile thuần phía giao diện FE.

### 2.4. Quy ước `null` vs `0`, Quyền sở hữu & Hạn mức R2

- `progress.percent === null` → hiển thị **`Chưa có dữ liệu`** (khác với `0` → `0%`).
- Hồ sơ (`Profile`): điểm TOEIC hiện tại/mục tiêu để trống gửi `null`, không ép về `0`.
- Chỉ **Chủ khóa (`course.owner.id === profile.id`)** mới thấy và gọi được thao tác sắp xếp (`moveItem`) và quản lý chia sẻ (`setGrant`, `setVisibility`). Editor/Contributor không được hiện nút đổi thứ tự (R42).
- Hạn mức R2 (`getUsage`): FE hiển thị cảnh báo ở mức **≥ 80%** và chuyển màu thanh sang đỏ (`danger`) ở mức **≥ 90%**. Khi gọi `PUT putUrl` ở chế độ HTTP thật, FE gửi `credentials: 'omit'` và `Content-Type` khớp `Upload.contentType` (nhờ Codex/DevOps cấu hình CORS cho bucket R2 tương ứng).

---

## 3. Đề xuất nâng cấp Contract v1.1 (Chờ Chủ dự án & Codex duyệt)

Các điểm dưới đây **không chặn việc tích hợp v1.0.0**, nhưng được phát hiện rõ trong quá trình triển khai & đo hiệu năng bằng Playwright CLI. Nếu được duyệt cho v1.1, hiệu năng và độ chặt chẽ của kiểu dữ liệu sẽ cải thiện rất lớn:

| # | Màn hình | Thao tác | operationId hiện tại (v1.0.0) | Khoảng trống / Vấn đề gặp phải | Đề xuất thay đổi cho v1.1 | Tác động nếu giữ v1.0.0 |
| --- | --- | --- | --- | --- | --- | --- |
| **C01** | Luyện đề (`/practice`) | Liệt kê tất cả đề (`ACT14`/`ACT07`) từ kho đề và các khóa học | `listCourses` → `getOutline` × N → `getLesson` × M | Phát sinh **N+1 requests** mỗi lần mở trang. Dù FE đã dùng `Promise.all` (rút từ 3,1s → ~0,95s trên mock), khi dữ liệu thật lớn (hàng chục khóa / hàng trăm bài) sẽ gây tải nặng cho BE và trình duyệt. | Bổ sung `GET /me/practice-activities` (`listPracticeActivities`) hỗ trợ lọc `source=examBank\|course`, `courseId`, `q`; trả kèm `courseId`, `courseTitle`, `courseTemplate`, `chapterTitle`, `lessonId`, `lessonTitle`, `activityId`, `activityTitle`, `type`, `estimatedSeconds`, `runId`. | Vẫn chạy được bằng `Promise.all` trên v1.0.0, nhưng sẽ chậm dần khi số bài > 50–100. |
| **C02** | Flashcard Hub (`/flashcards`) | Liệt kê tất cả bộ thẻ (`ACT08`) theo khóa học/chương kèm số lượng thẻ | `listCourses` → `getOutline` × N → `getLesson` × M → `listCards` × K | Tương tự C01, phát sinh **3 tầng N+1** (tốn ~3,5s khi tuần tự, ~0,95s sau `Promise.all`). | Bổ sung `GET /me/decks` (`listDecks`) trả danh sách bộ thẻ (`courseId`, `courseTitle`, `chapterTitle`, `lessonId`, `activityId`, `title`, `cardCount`, `dueCount`). | Vẫn chạy được bằng `Promise.all` trên v1.0.0, nhưng tốn nhiều request khi số bộ thẻ tăng. |
| **C03** | Chi tiết khóa học (`/courses/:courseId`) | Hiển thị nút trực tiếp **"Học Flashcard"** (`ACT08`) hoặc **"Làm đề ngay"** (`ACT14`/`ACT07`) và checkbox chọn gộp phần từ vựng | `getOutline` → `getLesson` × M (+ `listCards` cho khóa từ vựng) | `LessonSummary` trong `getOutline` chưa cho biết loại hoạt động bên trong bài và số thẻ, buộc FE phải gọi `getLesson` cho toàn bộ bài của khóa ngay khi vào chi tiết khóa. | Mở rộng `LessonSummary` thêm trường tùy chọn: `activityTypes?: ActivityType[]`, `deckIds?: string[]`, `cardCount?: number`, `primaryExamActivity?: { id, title, type }`. | Vẫn chạy được trên v1.0.0 nhờ query nền `course-lesson-meta`, nhưng phát sinh thêm M request mỗi lần mở khóa. |
| **C04** | Phòng làm đề (`/attempts/:id`) | Hiển thị đề Speaking / Writing chuẩn ETS & Part 7 đoạn đôi/ba | `getAttempt`, `savePaper` | FE đang phải parse `prep:`, `resp:`, `minWords:` từ mảng chuỗi `Question.tags` và tách đoạn văn Part 7 bằng ký tự `\n---\n` trong `Question.passage`. Dễ lỗi nếu dữ liệu nhập tay không đúng chuỗi. | Thêm trường tùy chọn tường minh trên `Question` (và `QuestionInput`): `prepSeconds?: number`, `responseSeconds?: number`, `minWords?: number`, `passages?: string[]`. | Vẫn chạy tốt trên v1.0.0 nếu BE/nhập liệu tuân thủ đúng quy ước `tags` và `\n---\n` ở mục 2.1. |
| **C05** | Ôn gộp Flashcard (`/flashcards/multi`) | Gộp thẻ từ nhiều học phần người dùng tick chọn ở Khóa học hoặc Flashcard Hub | `listCards(activityId)` × K | Phải gọi song song K request riêng nếu người dùng chọn 10–20 ngày cùng lúc. | Tùy chọn bổ sung `GET /cards?activityIds=id1,id2,...` (`listCardsBatch`) hoặc giữ `Promise.all(listCards)` ở v1.0.0. | Tác động thấp với 2–10 bộ; đáng cân nhắc nếu hay ôn gộp cả 30 ngày. |
| **C06** | Học từ vựng (`FlashcardStudyPage`) | Ghi nhận tiến độ hoàn thành bài học từ vựng khi người học nhảy thẳng từ Khóa học sang `/flashcards/:activityId` | `rateCard` + `saveProgress` | `rateCard` hiện chỉ cập nhật lịch ôn SRS (`Review`), chưa tự cập nhật tiến độ hoạt động `ACT08` trong `run` của khóa học (trừ khi FE gọi thêm `saveProgress`). | Thống nhất nghiệp vụ BE: `rateCard` có tự đánh dấu tiến độ `ACT08` không, hay FE gọi kèm `saveProgress` khi hoàn tất lượt ôn bộ thẻ. | Hiện tiến độ SRS cập nhật bình thường; tiến độ % khóa `Từ vựng Flashcard` cần chốt quy tắc hoàn thành 1 lượt ôn. |

---

## 4. Điểm kiểm tra nhanh khi Codex ghép BE thật với FE

1. **Bật chế độ HTTP thật ở FE**:
   Tạo `FE/.env.local` với:
   ```env
   VITE_API_MODE=http
   ```
2. **Proxy API**: Chỉnh target `/api/v1` trong [FE/vite.config.ts](../FE/vite.config.ts) trỏ tới cổng ASP.NET Core (cookie `__Host-4sfl` yêu cầu cùng origin qua proxy hoặc HTTPS localhost khi test cookie `Secure`).
3. **Upload Cloudflare R2 (`PUT putUrl`)**:
   - Đảm bảo `prepareUpload` / `preparePrivateUpload` trả về `putUrl` và `contentType` khớp nhau.
   - Đảm bảo R2 CORS policy cho phép method `PUT`, header `Content-Type` từ origin FE.
4. **Kiểm tra chữ ký gọi API tại FE**:
   - Toàn bộ các lời gọi HTTP thật nằm gói gọn trong `httpService` ở [FE/src/api/service.ts](../FE/src/api/service.ts).
   - Nếu có thay đổi `contracts/openapi.yaml` ở v1.1, quy trình đồng bộ:
     1. Chủ dự án duyệt thay đổi → Codex cập nhật `contracts/openapi.yaml`.
     2. Chạy `npx openapi-typescript ../contracts/openapi.yaml -o src/api/schema.d.ts` trong `FE/`.
     3. Cập nhật `service.ts`, `mockService.ts` và kiểm thử lại bằng `npm run build` + Playwright CLI.
