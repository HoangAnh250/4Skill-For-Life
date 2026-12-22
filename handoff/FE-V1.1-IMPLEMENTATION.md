# 4Skill For Life · Báo cáo triển khai Frontend theo API Contract v1.1.0 (C01–C07)

Ngày hoàn thành: 22/12/2026 · Nhánh Git: `FeV2` (giao diện **Sovereign Purple** giữ nguyên 100%)
Bám sát: [handoff/API-V1.1-RELEASE.md](API-V1.1-RELEASE.md), [contracts/openapi.yaml](../contracts/openapi.yaml) v1.1.0 (93 API), [contracts/README.md](../contracts/README.md), [FE/src/api/schema.d.ts](../FE/src/api/schema.d.ts), [BE/database/002_v11.sql](../BE/database/002_v11.sql).

> **Xác nhận phạm vi:** Không chỉnh sửa bất kỳ file nào trong `BE/` hay `contracts/`. `FE/src/api/schema.d.ts` khớp mã băm SHA-256 100% với `contracts/schema.d.ts`.

---

## 1. Chi tiết từng hạng mục C01–C07 đã triển khai

| Mã | Hạng mục | Chi tiết triển khai phía Frontend |
| --- | --- | --- |
| **Schema & Service** | Đồng bộ 93 thao tác OpenAPI v1.1.0 | • Xuất các kiểu sinh tự động mới trong `types.ts`: `PracticeItem`, `DeckSummary`, `DeckGroup`, `ResourceInput`, `ResourceProgress`, `CardOutcome`, `DeckCompletion`.<br>• Bổ sung 3 API mới vào `service.ts` (`httpLearningService` + `mockLearningService`): `listPracticeActivities`, `listDecks`, `listCardsBatch` (tự khử trùng lặp giữ thứ tự đầu, tự chia lô tối đa **50 ID/lần** và serialize `activityIds=id1,id2` đúng chuẩn `style: form, explode: false`) + `editActivity` (`PUT /activities/{id}`). |
| **C01** | `PracticeHubPage` → `GET /me/practice-activities` | • Gỡ hoàn toàn vòng lặp N+1 `discoverPracticeActivities` (`listCourses → getOutline → getLesson`).<br>• Truyền trực tiếp bộ lọc `source=examBank \| course`, `courseId`, `q` lên `listPracticeActivities`.<br>• Giữ cache `['practice-activities', 'catalog']` cho số đếm trên tab và dropdown khóa nguồn; khi chưa lọc chỉ gửi **1 request** duy nhất. |
| **C02** | `FlashcardHubPage` → `GET /me/decks` | • Gỡ hoàn toàn 3 tầng N+1 `discoverDecks` (`listCourses → getOutline → getLesson → listCards`).<br>• Hiển thị tách biệt rõ ràng **`dueCount` (`X đến hạn`)** và **`newCount` (`Y thẻ mới`)** trên từng card bộ thẻ — tuyệt đối không cộng gộp `newCount` vào nhãn *"đến hạn"*. |
| **C03** | `CourseDetailPage` → `LessonSummary` v1.1 | • Đọc trực tiếp `activityTypes`, `deckIds`, `cardCount`, `primaryExamActivity`, `runId` từ `getOutline` (`LessonSummary.runId ?? outline.runId`).<br>• Chỉ kích hoạt query fallback `course-lesson-meta` nếu phát hiện server v1.0 chưa trả `activityTypes`. Với API v1.1, mở `/courses/:courseId` phát sinh **0 lời gọi `getLesson` và 0 lời gọi `listCards`**. |
| **C04** | `Question` & `AuthorQuestion` v1.1 | • `ExamSkillQuestionCard`: dùng toán tử `??` để ưu tiên `question.prepSeconds` (bảo toàn đúng giá trị `0`, tự ẩn nút đếm ngược chuẩn bị khi `prepTarget === 0`), `question.responseSeconds`, `question.minWords`; fallback về `tags` (`prep:`, `resp:`, `minWords:`) khi thiếu.<br>• `ExamAttemptPage`: ưu tiên `question.passages[]` cho Part 7 đoạn đôi/ba, fallback tách `passage` theo `\n---\n`.<br>• `CourseEditorPage` & `mockService.savePaper`: bổ sung nhập `passages`, `prepSeconds`, `responseSeconds`, `minWords` và đồng bộ ngược sang `passage`/`tags` ở mock. |
| **C05** | `FlashcardStudyPage` → `GET /cards?activityIds=...` | • Dùng `listCardsBatch` cho cả **đơn bộ** (`/flashcards/:activityId`) lẫn **ôn gộp** (`/flashcards/multi?decks=...`) để luôn có đầy đủ `{ activityId, courseId, lessonId, runId, cards }` kể cả khi mở trực tiếp URL hoặc **F5**.<br>• Khi gặp `403` trên lô, lập tức xóa cache `['flashcard-decks']`, làm mới `['courses']` / `['outline']` và hiển thị `ForbiddenState`. |
| **C06** | Hoàn thành `ACT08` (Quyết định 1A, 2A, 3C) | • **1A (Flip + SRS Bật):** Đủ điều kiện khi đánh giá toàn bộ thẻ của bộ, kể cả **`Quên (again)`**.<br>• **2A (Flip + SRS Tắt):** Đủ điều kiện khi mở mặt đáp án từng thẻ, **không gọi `rateCard`**.<br>• **3C (MC / Write):** Thu thập câu trả lời `response` thực tế cho từng `cardId` (chỉ tính lượt đủ bộ, bỏ qua lượt ôn câu sai / thẻ gắn sao / sổ từ cá nhân), gửi `saveProgress(..., { action: 'complete', deckCompletion })` với `direction` (`frontToBack` / `backToFront`), `srsEnabled`, `outcomes`.<br>• **Mock & UI ngưỡng `minScorePercent`:** Chấm bằng chuẩn Unicode NFC + trim + gộp khoảng trắng + không phân biệt hoa thường (giữ dấu tiếng Việt), so ngưỡng trước làm tròn `correctCount * 100 >= minScorePercent * deckSize`. Chưa đạt trả `200` kèm `lastDeckScorePercent`, không xóa mốc đã đạt; `setLessonProgress` chặn vượt ngưỡng bằng `409 THRESHOLD_NOT_MET`. Thêm nút *Đặt 80% / Tắt ngưỡng* trong `CourseEditorPage` (bỏ trường `minScorePercent` khỏi JSON khi tắt).<br>• **Đồng hồ thời gian thực & Idempotency:** Tạo [FE/src/lib/studyTimer.ts](../FE/src/lib/studyTimer.ts) tự dừng khi tab ẩn hoặc không tương tác > 60 giây, tự động `save` theo chu kỳ ≤ 120 giây, và giữ nguyên `eventId` khi retry; `mockService` chống cộng lặp bằng `processedEvents[eventId]`.<br>• **Ôn gộp nhiều bộ:** Đánh giá và gửi `saveProgress` độc lập cho từng bộ đủ điều kiện kèm đúng `activityId` và `runId` (tự gọi `startRun` nếu `runId === null`). |
| **C07** | Tiếp tục đúng tài nguyên (`resourceId`, `lastResourceId`, `resourceProgress`) | • Gắn `resourceId` UUID ổn định cho toàn bộ `Resource` trong `mockStore.ts`; `createActivity` tạo ID mới, `editActivity` giữ ID khi cùng cha & cùng nguồn, đổi nguồn cấp ID mới.<br>• `LessonPlayerPage` + `ResourceViewer` dùng `resourceId` làm khóa ưu tiên, khôi phục độc lập cả 2 khung Split View (`ACT02` Track 10 + `positionMs` và `ACT03` PDF + `page`) khi mở bài / F5 / đổi thiết bị.<br>• Khi `lastResourceId` trỏ tới tài nguyên đã bị xóa, tự chọn tài nguyên hợp lệ đầu tiên và chỉ dùng mốc của chính nó (hoặc `0`ms / trang `1`).<br>• Một bộ đếm `useActiveStudyTimer` duy nhất trên `LessonPlayerPage` (hỗ trợ nghe audio nền) để **không tính trùng thời gian** khi mở 2 khung Split View.<br>• Giữ trọn bản sửa `UI-RECHECK-201adea.md`: trên `VITE_API_MODE=http`, chuyển tab `Audio → PDF → Audio` vẫn giữ nguyên thẻ `<audio>` và `currentTime` tiếp tục tăng. |

---

## 2. Danh sách file Frontend đã thêm / sửa

| File | Mục đích |
| --- | --- |
| [FE/src/lib/studyTimer.ts](../FE/src/lib/studyTimer.ts) *(mới)* | Hook `useActiveStudyTimer` đo thời gian học thực tế (dừng khi tab ẩn / idle > 60s, giới hạn ≤ 120s/checkpoint, hỗ trợ giữ `eventId` khi retry). |
| [FE/src/api/types.ts](../FE/src/api/types.ts) | Export kiểu mới v1.1.0 (`PracticeItem`, `DeckSummary`, `DeckGroup`, `ResourceInput`, `ResourceProgress`, `CardOutcome`, `DeckCompletion`, `ListPracticeActivitiesParams`, `ListDecksParams`). |
| [FE/src/api/service.ts](../FE/src/api/service.ts) | Triển khai HTTP & interface cho `listPracticeActivities`, `listDecks`, `listCardsBatch` (chunk ≤ 50, comma-separated `querySerializer`) và `editActivity`. |
| [FE/src/api/mock/mockStore.ts](../FE/src/api/mock/mockStore.ts) | Gắn `resourceId` UUID định danh ổn định cho toàn bộ tài nguyên, bổ sung dữ liệu C04 (`prepSeconds`, `responseSeconds`, `minWords`, `passages`), nâng bộ `Day 04` lên 10 thẻ kèm `minScorePercent: 80`, thêm `processedEvents`, lưu state vào `localStorage` (`4sfl_mock_state_v8`) để kiểm thử xuyên tab / F5. |
| [FE/src/api/mock/mockService.ts](../FE/src/api/mock/mockService.ts) | Triển khai đầy đủ logic server v1.1.0: C01, C02 (`dueCount`/`newCount` tách riêng), C03 (`Outline.runId` + `LessonSummary`), C04 sync `savePaper`, C05 (`listCardsBatch` + 403/422), C06 (validate/chấm `deckCompletion` + `eventId` idempotent + chặn vượt ngưỡng ở `setLessonProgress`), C07 (`resourceProgress` + `lastResourceId` + `editActivity`). |
| [FE/src/features/practice/PracticeHubPage.tsx](../FE/src/features/practice/PracticeHubPage.tsx) | Chuyển sang `listPracticeActivities` (C01). |
| [FE/src/features/flashcards/FlashcardHubPage.tsx](../FE/src/features/flashcards/FlashcardHubPage.tsx) | Chuyển sang `listDecks` (C02), hiển thị tách biệt `dueCount` và `newCount`. |
| [FE/src/features/courses/CourseDetailPage.tsx](../FE/src/features/courses/CourseDetailPage.tsx) | Đọc `LessonSummary` v1.1 trực tiếp không gọi `getLesson` N+1 (C03). |
| [FE/src/features/practice/ExamSkillQuestionCard.tsx](../FE/src/features/practice/ExamSkillQuestionCard.tsx) | Ưu tiên `prepSeconds` (`??` giữ `0`), `responseSeconds`, `minWords` (C04). |
| [FE/src/features/practice/ExamAttemptPage.tsx](../FE/src/features/practice/ExamAttemptPage.tsx) | Ưu tiên `passages[]` cho Part 7, fallback `---` (C04). |
| [FE/src/features/authoring/CourseEditorPage.tsx](../FE/src/features/authoring/CourseEditorPage.tsx) | Cho phép đặt/tắt ngưỡng `minScorePercent` cho `ACT08` (bỏ trường khi tắt), bảo toàn `resourceId` khi sửa, hỗ trợ nhập C04 trong `savePaper`. |
| [FE/src/features/flashcards/FlashcardStudyPage.tsx](../FE/src/features/flashcards/FlashcardStudyPage.tsx) | Chuyển sang `listCardsBatch` (C05), xử lý 403 xóa cache, triển khai đầy đủ C06 (1A/2A/3C, gộp nhiều bộ, SRS bật/tắt xuyên 3 chế độ, timer thực + `eventId` idempotent). |
| [FE/src/features/flashcards/FlashcardPracticeModes.tsx](../FE/src/features/flashcards/FlashcardPracticeModes.tsx) | Hỗ trợ `srsEnabled` cho MC/Write (tắt SRS không gọi `rateCard`), thu thập `CardOutcome` chỉ trên lượt đủ bộ, hiển thị trạng thái đạt/chưa đạt ngưỡng từ phản hồi server. |
| [FE/src/features/lesson/ResourceViewer.tsx](../FE/src/features/lesson/ResourceViewer.tsx) | Dùng `resourceId` làm khóa tài nguyên (`getResourceKey`), gửi mốc `positionMs`/`page` kèm `resourceId`, giữ nguyên luồng remount `<audio>` HTTP. |
| [FE/src/features/lesson/LessonPlayerPage.tsx](../FE/src/features/lesson/LessonPlayerPage.tsx) | Khôi phục độc lập Split View theo `lastResourceId` & `resourceProgress` (có fallback khi tài nguyên bị xóa), thay số giây cứng bằng 1 `useActiveStudyTimer` duy nhất (C07). |

---

## 3. Kết quả kiểm thử (Typecheck, Build, Playwright Mock & HTTP thật)

### 3.1. Typecheck & Production Build
- Chạy `npm run build` (`tsc -b && vite build`) trong `FE/`: **PASS (`BUILD_EXIT: 0`, 0 lỗi TypeScript, 0 lỗi Vite)**.

### 3.2. Kiểm thử Playwright — Chế độ Mock (`Desktop 1440×900` & `Mobile 390×844`)
- **C01 (`/practice`)**: `all: 5`, `examBank: 2`, `fromCourses: 3` — **PASS**.
- **C02 (`/flashcards`)**: Hiển thị tách biệt `1 đến hạn` và `1 thẻ mới` (Day 01), `10 thẻ mới` (Day 04) — **PASS**.
- **C03 (`/courses/...0600`)**: Hiển thị đủ `3 thẻ`, `10 thẻ` từ `LessonSummary` — **PASS**.
- **C04 (Exam Room)**: Part 7 hiện 2 tab `Văn bản 1` / `Văn bản 2` từ `passages[]`, Speaking hiện `Chuẩn bị 45s / Nói 45s`, Writing hiện `/ ~10 từ` — **PASS**.
- **C05 + C06 gộp 2 bộ sau F5 (`/flashcards/multi?decks=...0603,...0621`)**:
  - Sau F5 vẫn đủ `1 / 7` thẻ.
  - Bộ 1 đánh giá đủ 3/3 thẻ (có `Quên / again`) → `completed: true`, `lastDeckScorePercent: null`.
  - Bộ 2 mới đánh giá 1/4 thẻ → `completed: false` — **PASS**.
- **C06 Ngưỡng 80% trên Day 04 (10 thẻ, chế độ Trắc nghiệm)**:
  - Lượt `7/10` → `completed: false`, `lastDeckScorePercent: 70`, UI hiện *"Chưa đạt ngưỡng hoàn thành (70% / yêu cầu 80%)"* — **PASS**.
  - Lượt `8/10` → `completed: true`, `lastDeckScorePercent: 80`, UI hiện *"Đã đạt hoàn thành bộ thẻ (80%)"* — **PASS**.
- **C06 Tắt SRS + Lật thẻ 3D (Day 03, không ngưỡng)**:
  - Lật đủ 4/4 thẻ khi tắt SRS → `completed: true`, số bản ghi `reviews` không tăng (0 lời gọi `rateCard`) — **PASS**.
- **C07 Track 10 tại `00:12` + PDF Trang 3 → F5 → Tab/thiết bị khác**:
  - Sau F5: `Track 10`, `00:12`, `Trang 3 / 6` — **PASS**.
  - Mở trang mới đọc state bền vững: `Track 10`, `00:12`, `Trang 3 / 6` — **PASS**.
- **Mobile `390×844` & Console**: `horizontalOverflow: false`, `consoleErrors: []` — **PASS**.

### 3.3. Kiểm thử Playwright — Chế độ HTTP thật (`VITE_API_MODE=http` + Server v1.1 cục bộ + WAV thật HTTP Range 206)
Đã chạy Vite ở `VITE_API_MODE=http` kết nối tới server HTTP cục bộ mô phỏng đúng OpenAPI v1.1.0 (có CORS `credentials: true` và stream file WAV 20 giây hỗ trợ `206 Partial Content`):
- **Kiểm tra Network Zero N+1 & Query Format:**
  - `/practice` gọi `GET /api/v1/me/practice-activities` (**PASS**).
  - `/flashcards` gọi `GET /api/v1/me/decks` (**PASS**).
  - `/courses/:id` chỉ gọi `GET /api/v1/courses/:id`, **0 lời gọi `GET /api/v1/lessons/*`** trước khi mở trình học (**PASS**).
  - `/flashcards/multi?decks=a,b` gọi chính xác `GET /api/v1/cards?activityIds=00000000-0000-4000-8000-000000000603,00000000-0000-4000-8000-000000000621` dạng phẩy không nổ mảng (**PASS**).
- **Kiểm tra Mobile `390×844` C07 + `UI-RECHECK-201adea.md` (WAV thật):**
  - Chọn **Track 10**, phát WAV thật (`t = 0.77s`, `paused = false`) → chuyển tab **Tài liệu PDF** lật tới **Trang 3 / 6** → quay lại tab **Audio nghe**:
    - Thẻ `<audio>` tồn tại (`exists: true`), `currentTime` tiếp tục tăng `1.53s → 2.43s` (`audioAdvancingAfterTabSwitch: true`) — **PASS**.
  - Payload `PUT /api/v1/activities/{id}/progress` gửi đúng `resourceId` + `positionMs` (Audio) và `resourceId` + `page: 3` (PDF) — **PASS**.
  - Tạm dừng rồi **F5**: khôi phục đúng **Track 10** và **Trang 3 / 6** từ HTTP server — **PASS**.

---

## 4. Các điểm cần phối hợp với Codex khi dựng ASP.NET Core Backend

1. **Bind query `activityIds` trên `GET /api/v1/cards`**:
   - FE gửi đúng chuẩn OpenAPI `style: form, explode: false` (`?activityIds=uuid1,uuid2,...`, tối đa 50 UUID/lần). ASP.NET Core mặc định model binding mảng `string[]` theo `explode: true` (`?activityIds=uuid1&activityIds=uuid2`), nên Codex cần custom model binder hoặc nhận chuỗi `[FromQuery] string activityIds` rồi tách theo dấu phẩy `,` để parse UUID & kiểm tra `1..50`.
2. **Định dạng `Content-Range` / `Accept-Ranges` & `Content-Disposition` cho Media thật (C07)**:
   - Audio stream (`requestAccess`) cần `Accept-Ranges: bytes` và `206 Partial Content` để `<audio>` khôi phục `currentTime` mượt khi chuyển tab/F5.
   - PDF xem trực tiếp (`action: 'view'`) cần `Content-Type: application/pdf`, `Content-Disposition: inline`, không chặn iframe cùng origin.
3. **Bỏ trường `minScorePercent` khi DB là `NULL` (C06)**:
   - FE đã bỏ key `minScorePercent` trong `ActivityInput` khi tác giả bấm *"Tắt ngưỡng"*. Phía BE serializer cần bỏ qua trường `minScorePercent` (không xuất `"minScorePercent": null`) để khớp chặt `additionalProperties: false` và `type: number` trong OpenAPI v1.1.0.
4. **Hành vi `editActivity` với `ResourceInput.resourceId` (C07)**:
   - Khi tạo mới hoạt động, FE bỏ trống `resourceId`; khi sửa hoạt động giữ nguyên tài nguyên, FE gửi lại `resourceId` cũ. BE cần xác minh cùng cha & cùng nguồn trước khi bảo toàn ID, tránh client gán nhầm ID giữa 2 tài nguyên khác nguồn.
5. **Chuẩn hóa chuỗi chấm `mc`/`write` ở BE (C06)**:
   - FE đã đồng bộ quy tắc so sánh phía client (`normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()`) khớp 100% với đặc tả BE (giữ dấu tiếng Việt). Trong `Write` mode, nếu người học bấm *"Không biết"* (không gõ chữ), FE gửi chuỗi `"(không biết)"` thay vì rỗng để không kích hoạt lỗi 422 thiếu `response` mà vẫn được BE chấm sai (0 điểm cho câu đó).
