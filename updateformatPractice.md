# Nâng cấp UI Phòng làm đề & Luyện kỹ năng chuẩn Format ETS TOEIC

**Ngày cập nhật:** 21/12/2026  
**Phạm vi:** Frontend (`FE/`) — không thay đổi API Contract v1.0.0.

---

## 1. Lý do cần nâng cấp UI phòng làm đề

Trong phiên bản Đợt 2 đầu tiên, màn hình làm đề (`ExamAttemptPage`) sử dụng một bố cục cố định 3 cột cho mọi loại câu hỏi. Khi đối chiếu trực tiếp với giao diện thực tế và chuẩn đề thi **ETS TOEIC New Format (4 kỹ năng)**, phát sinh 5 điểm chưa tối ưu:

1. **Khung đoạn văn cột trái bị trống thừa ở phía dưới** khi ngữ liệu ngắn (VD: thông báo 1–2 dòng của Part 7 mẫu) do bị kéo giãn theo chiều cao khung câu hỏi bên cạnh.
2. **Dư cột trái vô nghĩa ở Part 2 và Part 5**: Part 2 (*Question–Response*) chỉ có audio và 3 lựa chọn A–B–C; Part 5 (*Incomplete Sentences*) là câu đơn độc lập không có đoạn văn chung — việc giữ cột trái cố định tạo ra khung rỗng gây phân tâm.
3. **Chưa hiển thị trực quan Audio & Hình ảnh/Biểu đồ cho Listening (Part 1, 3, 4)**: Trong đề TOEIC Listening, thí sinh cần nghe audio (1 lần khi thi thật hoặc tua lại khi luyện tập) kèm ảnh mô tả (Part 1) hoặc bảng/biểu đồ (Part 3–4) ngay cạnh 3 câu hỏi chung nhóm.
4. **Chưa có thanh chuyển nhanh theo Part (`Part 1` → `Part 7`) và hỗ trợ đoạn văn đôi/ba (Double/Triple Passage)**: Khi làm đề dài hoặc Full Test 200 câu, người học cần nhảy nhanh theo từng Part và chuyển mượt giữa *Văn bản 1 / Văn bản 2 / Văn bản 3* ở Part 7.
5. **Luyện Speaking & Writing chưa có đồng hồ chuẩn ETS**: Thi thật Speaking có 2 pha nối tiếp (**Chuẩn bị 45s/3s → Trả lời 15s/30s/45s/60s**), còn Writing có khung giờ cứng theo dạng câu (**8 phút** cho Q1–5, **10 phút** cho Q6–7 Email, **30 phút** cho Q8 Essay ≥ 300 từ).

---

## 2. Chuẩn Format đề thi ETS TOEIC 4 Kỹ năng áp dụng

### A. TOEIC Listening & Reading (200 câu · 120 phút · 10–990 điểm)

| Phần | Part | Dạng bài | Số câu | Cấu trúc nhóm & phương án |
| --- | --- | --- | --- | --- |
| **Listening** (~45p, audio phát 1 lần khi thi thật) | **Part 1** | Photographs | 6 câu (Q1–6) | **1 ảnh + 1 audio → 1 câu** · 4 lựa chọn `A–D` |
| | **Part 2** | Question–Response | 25 câu (Q7–31) | **1 audio → 1 câu** · **chỉ 3 lựa chọn `A–C`** (không hình, không đoạn văn) |
| | **Part 3** | Conversations | 39 câu (Q32–70) | **1 audio hội thoại (+ bảng/hình nếu có) → 3 câu chung nhóm** · `A–D` |
| | **Part 4** | Talks | 30 câu (Q71–100) | **1 audio bài nói (+ bảng/hình nếu có) → 3 câu chung nhóm** · `A–D` |
| **Reading** (75p, tự phân bổ thời gian) | **Part 5** | Incomplete Sentences | 30 câu (Q101–130) | **Câu đơn độc lập** (không đoạn văn chung) · `A–D` |
| | **Part 6** | Text Completion | 16 câu (Q131–146) | **1 đoạn văn có 4 chỗ trống → 4 câu chung nhóm** · `A–D` |
| | **Part 7** | Reading Comprehension | 54 câu (Q147–200) | **Đoạn đơn: 2–4 câu** · **Đoạn đôi/ba liên kết: 5 câu** · `A–D` |

### B. TOEIC Speaking & Writing (Thi máy tính · 0–200 điểm mỗi kỹ năng)

- **Speaking (11 câu · ~20 phút)**:
  - `Q1–2` Read a text aloud: **45s chuẩn bị / 45s nói**
  - `Q3–4` Describe a picture: **45s chuẩn bị / 30s nói**
  - `Q5–7` Respond to questions: **3s chuẩn bị / 15s (Q5–6) · 30s (Q7)**
  - `Q8–10` Respond using provided info: **45s xem bảng + 3s chuẩn bị / 15s (Q8–9) · 30s (Q10 phát 2 lần)**
  - `Q11` Express an opinion: **45s chuẩn bị / 60s nói**
- **Writing (8 câu · 60 phút)**:
  - `Q1–5` Write a sentence based on a picture: **8 phút** (5 câu)
  - `Q6–7` Respond to a written request (Email): **10 phút / câu**
  - `Q8` Write an opinion essay: **30 phút** (mục tiêu ≥ 300 từ)

---

## 3. Các thay đổi UI đã triển khai trong `FE/`

### 1. Bố cục phòng làm đề thích ứng theo từng Part (`FE/src/features/practice/ExamAttemptPage.tsx`)
- **Thanh chuyển Part (`Part 1` → `Part 7`)**: Tự động sinh từ trường `question.part` trong dữ liệu API, hiển thị icon kỹ năng (`Headphones` cho Listening, `BookOpen` cho Reading), tiến độ `(đã trả lời / tổng câu)` của từng Part và dòng gợi ý quy tắc ETS.
- **Tự động đổi bố cục 2 cột vs 3 cột**:
  - **Part 2 & Part 5**: Ẩn cột ngữ liệu bên trái → chuyển sang **2 cột rộng rãi** (Câu hỏi chính + Bảng chuyển câu). Riêng **Part 2** đặt thanh phát audio ngay trên thẻ câu hỏi 3 phương án `A–B–C`.
  - **Part 1, 3, 4, 6, 7**: Dùng **3 cột cân đối (`items-start`)** — cột trái co gọn theo đúng chiều cao nội dung thực tế, bỏ khoảng trống thừa phía dưới.
- **Trình phát Audio cho bài thi (`ExamAudioStimulus`)**:
  - Tích hợp công tắc **"Thi thật (nghe 1 lần)"**: khi bật, audio khóa thanh tua và chỉ cho nghe đúng 1 lượt giống thi ETS; khi tắt, cho phép tua lại `-5s` để tự luyện tập.
- **Đa văn bản cho Part 7 (Double / Triple Passage)**:
  - Hỗ trợ tách nhiều văn bản liên kết bằng dấu phân cách `---` trong `question.passage` thành các tab **Văn bản 1 / Văn bản 2 / Văn bản 3** gọn gàng ở cột trái.
- **Bảng chuyển câu gom nhóm theo Part**: Dễ quan sát cấu trúc Full Test 200 câu và nhảy ngay tới nhóm câu hỏi (`Nhóm / Câu trước`, `Nhóm / Câu tiếp`).

### 2. Đồng hồ chuẩn ETS cho Speaking & Writing (`FE/src/features/lesson/SkillPracticePanes.tsx`)
- **Speaking (`ACT11`)**: Thêm bộ chọn dạng câu ETS (`Q1–2`, `Q3–4`, `Q5–7`, `Q8–10`, `Q11`) và nút **"Chuẩn bị 45s → Tự ghi"** tự động đếm ngược pha Preparation rồi kích hoạt ghi âm pha Response kèm mốc thời lượng mục tiêu.
- **Writing (`ACT12`)**: Thêm bộ chọn dạng câu ETS (`8 phút`, `10 phút`, `30 phút`), nút **Bấm giờ / Tạm dừng** và chỉ báo số từ so với mục tiêu khuyến nghị (`~100 từ` Email / `~300 từ` Essay).

### 3. Đề mẫu kiểm thử đủ mọi Part (`FE/src/api/mock/mockStore.ts`, `mockService.ts`)
- Giữ nguyên bài `Mini Test · Reading` gốc từ `handoff/fixtures.json` để đảm bảo nghiệm thu contract.
- Bổ sung thêm bài **"Mini Test Chuẩn ETS (Part 1, 2, 3, 5, 6, 7)"** trong trang **Luyện đề (`/practice`)** gồm đủ:
  - Part 1 (ảnh + audio + 4 đáp án A–D)
  - Part 2 (chỉ audio + 3 đáp án A–C)
  - Part 3 (1 audio hội thoại + bảng lịch phòng họp + 3 câu hỏi chung nhóm)
  - Part 5 (câu đơn không cột trái thừa)
  - Part 6 (đoạn Memo điền khuyết nhiều câu)
  - Part 7 (đoạn văn đôi Notice + Email với tab *Văn bản 1 / Văn bản 2*)

---

## 4. Tương thích API Contract v1.0.0

Toàn bộ nâng cấp trên **không làm thay đổi bất kỳ endpoint hay trường dữ liệu nào** trong `contracts/openapi.yaml`:
- Sử dụng đúng các trường đã có sẵn trong schema `Question`: `part`, `group`, `passage`, `options`, `resources` (`audio`, `image`, `pdf`), `tags`.
- Khi Backend ASP.NET Core trả đề thật (Part 1–7 hoặc Full Test 200 câu), UI sẽ tự động nhận diện `part`, `group` và `resources` để dựng đúng bố cục chuẩn thi thật.
