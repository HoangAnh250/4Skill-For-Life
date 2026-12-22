# 4Skill For Life · Thiết kế PostgreSQL v1

Dùng một PostgreSQL 15+ và một ứng dụng ASP.NET Core .NET 10 + EF Core/Npgsql. Phát triển một mình có thể dùng PostgreSQL local, không phụ thuộc Supabase. FE React chỉ gọi API. PostgreSQL lưu dữ liệu nghiệp vụ, Drive 5 TB lưu học liệu có sẵn, Cloudflare R2 lưu file người dùng, YouTube và video Drive phát theo quyền của nhà cung cấp.

[SQL khởi tạo](001_learning.sql) · [ERD](ERD.md) · [API v1](../../contracts/openapi.yaml) · [Đề xuất FE](../../handoff/CONTRACT-NOTES.md)

## Khởi tạo

Khi đã có PostgreSQL và database trống, từ BE/database chạy một lần bằng tài khoản migration

```sh
psql -v ON_ERROR_STOP=1 -d fourskill_dev -f 001_learning.sql
psql -v ON_ERROR_STOP=1 -d fourskill_dev -f 002_v11.sql
```

Script dùng transaction, tạo schema learning. Phiên bản sau dùng migration tăng dần. Đặt HasDefaultSchema("learning") và ánh xạ snake_case. Nếu dùng EF migrations, gọi tập tin này trong migration đầu và để EF quản lý lịch sử, tránh chạy thêm bằng psql trên cùng DB. Giữ chuỗi kết nối trong user secrets. Dùng tài khoản ứng dụng với quyền tối thiểu, chỉ INSERT/SELECT cho inspections. Chưa tạo user thật, chạy migration lên server hay nhập dữ liệu.

## 38 bảng theo nghiệp vụ

| Nhóm | Bảng | Luồng chính |
|---|---|---|
| Tài khoản | users, skill_scores, invites, invite_uses, auth_tokens, inspections | Đăng ký, phiên, đặt lại mật khẩu, kiểm tra có ghi nhật ký |
| Khóa học | courses, course_grants, course_members, chapters, lessons, activities | Quyền truy cập độc lập với yêu thích, lưu trữ và lịch sử |
| Kho | folders, blobs, assets, uploads, resources, imports, trash | Duyệt thư mục, phát tài nguyên, nhập dữ liệu và phục hồi |
| Tiến độ | runs, run_activities, lesson_progress, resource_progress, study_events, marks | Lượt học, checklist, thời gian, ghi chú |
| Đề thi | papers, questions, question_resources, answer_keys, attempts, answers | Phiên bản đề, bài làm, kết quả |
| Flashcard | decks, cards, reviews, ratings | Bộ thẻ chung, thẻ cá nhân và lịch ôn |
| Lộ trình | plans, roadmaps, roadmap_steps | Kế hoạch tuần, lịch học và thứ tự bài |

## Quy tắc khi triển khai .NET

Các giao dịch dưới đây cần BE thực thi. Khóa ngoại và CHECK chỉ bảo vệ các bất biến có trong DDL.

### Danh tính, quyền và lịch sử

- Chọn UUID, DateTime UTC cho timestamptz, DateOnly cho ngày, TimeOnly cho giờ địa phương. JSONB dành cho cấu hình hoặc danh sách con có schema theo DTO. Các trường cần lọc, tính điểm, phân quyền có cột riêng. users.goals lưu dailyMinutes, dailyWords, weak, priority, weekdays và goals. users.preferences lưu Preferences. Khởi tạo mặc định khi onboarding để luôn trả đủ DTO.
- Dùng PasswordHasher của ASP.NET Core Identity với store tùy chỉnh. DDL này cần adapter nếu dùng UserManager. Chặn username chứa @ để phân biệt email. auth_tokens lưu digest của mã phiên/reset. Cookie __Host-4sfl theo contract. Lưu khóa bảo vệ mã mời ngoài DB. Tạo admin đầu bằng lệnh bootstrap một lần. Khi đăng ký, khóa invite FOR UPDATE, kiểm tra hạn, trạng thái và số lượt, tạo users và invite_uses cùng giao dịch. Reset tiêu thụ token một lần, đổi security_stamp và thu hồi phiên.
- course_grants có hàng là Viewer, cờ bổ sung cho Editor, Contributor, Download, Duplicate. Chỉ owner sắp xếp, đổi phạm vi, cấp quyền. Private bỏ qua grant. Khi hạ về private nên xóa grant trong giao dịch để tránh tự mở lại người cũ. course_members chỉ lưu trạng thái cá nhân. Khi thu hồi quyền, giữ nguyên lịch sử, kiểm tra lại khi mở file, không trả đề hoặc tài nguyên gốc từ lịch sử đã mất quyền.
- Chỉ truy vấn course_access kèm user_id lấy từ phiên. published_catalog là danh sách nội bộ chưa lọc quyền. Luôn JOIN hai view khi cấp nội dung học viên. Tài liệu riêng, ghi âm, ghi chú và bài viết chỉ người sở hữu xem. Admin mở qua inspectResource sau khi ghi inspections với ticket và thời hạn. Rà soát quyền cho từng ID, kể cả file lồng trong thẻ hoặc câu hỏi. Không cấp truy cập DB trực tiếp cho client.
- Đổi thứ tự trong transaction khóa hàng courses. Kiểm tra owner, cùng khóa, đánh lại ordinal từ 0, kiểm tra unique cuối giao dịch. Tính cả hàng đã ẩn khi đánh lại vị trí. Chặn vòng lặp folders bằng recursive CTE dưới cùng khóa. Chỉ publish bài có hoạt động hợp lệ.

### File, hạn mức và xóa

- blobs.object_key là Drive file ID đích hoặc R2 object key, không lưu URL tạm, token hay bytes. Một asset có thể gắn nhiều resources. Dùng một asset cho mỗi file trong phạm vi một bản sao khóa. Giữ tên gốc, tên hiển thị, đường dẫn tương đối và thứ tự track. Khi nhập Drive, đối chiếu ID, tên, kích thước và thư mục. Chọn một bản chuẩn nếu có bản trùng và bỏ ZIP/shortcut khỏi danh sách phát. ACT01 dùng youtube hoặc driveVideo. Hai khóa Bổ trợ nghe và Luyện đề bổ sung sau. Không đoán mối quan hệ đề và audio từ tên file.
- storage_usage tính theo uploader kể cả Contributor và file trong thùng rác. Drive miễn quota. R2 dùng 1.000.000.000 byte/người và 9.000.000.000 byte toàn hệ thống. Mọi thao tác thay đổi quota dùng READ COMMITTED, gọi SELECT pg_advisory_xact_lock(44001) trước, sau đó đọc view bằng câu SQL kế tiếp. COALESCE tổng rỗng về 0. Kiểm tra cả used + reserved + requested, vượt trả 409. Chỉ khóa khi ghi DB. Không giữ khóa lúc truyền file.
- prepareUpload tạo reservation. finishUpload kiểm tra object đúng chủ, MIME, size và key, khóa upload, trả lại asset_id nếu đã xong. Nếu chưa hết hạn, tạo blob, asset và gán uploads.asset_id nguyên tử. Dọn object tạm hết hạn. Khi Duplicate, kiểm tra quyền và quota rồi sao chép cây, tạo ID mới, ánh xạ lại mọi liên kết, bỏ lịch sử và grant. Dùng chung blob bất biến, tính một lần mỗi asset bản sao, đếm tham chiếu trước khi xóa blob.
- Xóa mềm tạo trash và gán trash_id cho đúng hàng gốc trong cùng giao dịch. Ẩn cây con kể cả truy cập trực tiếp bằng ID. Phục hồi trong 15 ngày nếu cha còn truy cập được, xử lý trùng tên bằng 409. Job quá hạn xóa nội dung, bỏ tham chiếu con trước cha, dọn uploads, file và lịch ôn liên quan. Với ID nội dung còn FK lịch sử, giữ hàng tối thiểu có purged_at, xóa dữ liệu nội dung và thay tiêu đề bằng nhãn đã xóa. Chốt final_summary trước khi dọn. Với đề đang được attempts tham chiếu cần giữ kết quả, xóa ngữ liệu riêng và liên kết file khi hết thời hạn. Xóa trash sau khi gỡ trash_id. Job đối soát riêng dọn R2 không còn tham chiếu, tuyệt đối không xóa nguồn Drive.

### Tiến độ, đề thi và ôn tập

- runs có ba ID phạm vi đều null cho toàn khóa, hoặc một ID cho lượt học lại chương/bài/hoạt động. startRun tạo course_members trước. Xác nhận hoạt động thuộc phạm vi, tạo run_activities khi bắt đầu. Khi học lại một phần, dùng lượt mới nhất áp dụng cho từng hoạt động theo started_at. Tính lại tiến độ hiện tại khi đổi bài, giữ first_completed_at. Lưu final_summary cho lượt đã đóng. Lấy mẫu số là các bài published đang hiển thị, rỗng trả null. Tính checklist và manual theo contracts/README.md.
- saveProgress ghi study_events ON CONFLICT DO NOTHING RETURNING event_id. Chỉ cộng elapsed_seconds nếu vừa ghi mới. Gộp watched bằng phép hợp int8multirange của đoạn [startMs,endMs), giới hạn theo thời lượng. Quy đổi received_at theo users.timezone để tổng hợp giờ học, streak và widget. Giờ học thực tế cần FE gửi elapsedSeconds đo được.
- v1.1 lưu resourceId vào resource_progress cùng vị trí và trang. Khi thiếu ID, lưu cấp hoạt động. Chạy [002_v11.sql](002_v11.sql) sau 001 để lưu kết quả ACT08 trên study_events. DB đã có 001 chỉ chạy 002.
- savePaper tạo revision mới, cấp UUID mới cho câu. Không sửa phiên bản từng cấp cho học viên. Lưu resources riêng cho đề với question_only=true, không trả trong getLesson. Kiểm tra resource và question cùng activity. Đọc Question bằng projection chỉ lấy nội dung, giữ answer_keys riêng. startAttempt chốt paper_id, deadline và dùng unique partial để trả lượt active nếu có. saveAnswers, submitAttempt và job hết hạn cùng khóa attempts FOR UPDATE. Kiểm tra phiên, trạng thái và giờ server. Thay cả tập nháp, tăng draft_version. Khi nộp lặp trả kết quả đã chốt. Tạo feedback cho cả câu bỏ trống. correct và score_percent được phép null khi chờ chấm. Người học chỉ truy cập đáp án sau khi chốt. File nộp phải đúng purpose và thuộc người làm.
- C01–C03 dùng truy vấn dưới đây, C04 lưu passages, prep_seconds, response_seconds và min_words thành cột, adapter v1 ghép đoạn bằng dòng --- và xuất tags theo CONTRACT-NOTES.md. C05 lấy nhiều deck bằng ANY sau kiểm tra quyền. C06 đề xuất rateCard chỉ ghi rating và lịch ôn, hoàn thành bộ thẻ bằng saveProgress một lần khi kết thúc lượt. reviews chỉ có một đích trong card, lesson, question. Kiểm tra personal_owner_id khi ôn thẻ riêng. Tính task và finishDate từ plans, timezone và danh sách bài, không nhân bản lịch.

## Ví dụ danh mục cho trang Luyện đề và Flashcard

Tham số $1 là UUID người đang đăng nhập. Điều kiện due_at tính số thẻ đã có lịch đến hạn. Thẻ mới chưa ôn được tính riêng nếu UI cần.

```sql
SELECT p.*, totals.card_count, totals.due_count
FROM learning.published_catalog p
JOIN learning.course_access a ON a.course_id=p.course_id AND a.user_id=$1
LEFT JOIN LATERAL (
    SELECT count(*) AS card_count,
           count(*) FILTER (WHERE r.due_at <= now()) AS due_count
    FROM learning.cards c
    LEFT JOIN learning.reviews r ON r.card_id=c.id AND r.user_id=$1
    WHERE c.deck_id=p.activity_id AND c.trash_id IS NULL
) totals ON p.kind='ACT08'
WHERE p.kind IN ('ACT07','ACT14','ACT08')
ORDER BY p.course_id,p.chapter_order,p.lesson_order,p.activity_order;
```

Các view phục vụ truy vấn BE. Đã chốt [API 1.1.0](../../handoff/API-V1.1-RELEASE.md) ngày 22/12/2026.
