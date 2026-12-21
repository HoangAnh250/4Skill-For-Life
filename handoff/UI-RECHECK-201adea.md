# Kiểm tra lại UI · 201adea

Chrome + Playwright, 390×844 và 1366×768. Kiểm tra tập trung vào 8 điểm của báo cáo trước. Chrome DevTools không ghi nhận cảnh báo hoặc lỗi Dashboard trong lần kiểm tra.

## Ưu tiên cao · #1 và #2 · Phát lại audio HTTP sau khi chuyển tab

Chạy Vite với VITE_API_MODE=http. Playwright trả dữ liệu mẫu cho API và một WAV 20 giây cho URL stream. Dùng mã FE của commit đang kiểm tra. Chưa ghép ASP.NET, Drive hay R2 thật. Chưa xác nhận PDF thật, ảnh đề thi HTTP và URL hết hạn.

1. Mobile, mở /lessons/00000000-0000-4000-8000-000000000202, chọn Track 10.
2. Trước khi đổi tab có 1 audio, paused=false, currentTime=2,263 giây, duration=20.
3. Chọn Tài liệu PDF rồi quay lại Audio nghe. Giao diện vẫn hiện Track 10, 00:02 và Tạm dừng, nhưng document.querySelectorAll("audio").length bằng 0.
4. Bấm Tạm dừng rồi Phát audio, chờ 1,2 giây. Số phần tử audio vẫn bằng 0 và đồng hồ đứng yên. [Ảnh](recheck-201adea/http.png).

Kiểm tra FE/src/features/lesson/ResourceViewer.tsx dòng 722, 797 và 901. currentStreamUrl lấy từ state cục bộ, khi mount lại bị mất URL. Store vẫn giữ activeAudioId nên nút phát chỉ togglePlay. Cần lấy lại URL khi thiếu, khôi phục currentTime sau loadedmetadata và đồng bộ trạng thái theo trình phát. Chặn phát khi bị thu hồi quyền. Nghiệm thu bằng currentTime tăng sau khi quay lại và sau khi bấm phát lại, chỉ có một nguồn phát. Kiểm tra thêm chuyển qua Checklist.

## Các điểm đã kiểm tra

- #1 mock giữ Track 10 qua PDF và Checklist ở 00:02 rồi 00:03. [Ảnh](recheck-201adea/track.png).
- #3 hết cắt dọc. Ở 390px, sau khi chọn A và chuyển Part 7, dòng Đã trả lời 1/10 câu · … vẫn ẩn trạng thái Đã lưu. Nên rút thành 1/10 · Đã lưu. [Ảnh](recheck-201adea/exam.png).
- #4 thông báo nộp bài nằm trên thanh điều hướng. [Ảnh](recheck-201adea/result.png).
- #5 tắt Thẻ cần ôn trên desktop đã đổi nhãn sang Bài hoàn thành.
- #6 hiển thị 99,6%, còn 4 MB, nút thử nằm trong menu mock. [Ảnh](recheck-201adea/lib.png).
- #7 tiêu đề khóa rõ hơn khi quan sát trực tiếp. Chưa đo tỷ lệ tương phản. [Ảnh](recheck-201adea/board.png).
- #8 không thấy mã Wxx, Rxx hoặc API v1 ở Dashboard, Luyện đề, Kho tài liệu và Tạo khóa. Placeholder đã rút gọn.

---

## Kết quả sửa & kiểm thử lại bằng WAV 20 giây qua HTTP (`VITE_API_MODE=http`)

Đã xử lý triệt để cả 2 điểm tồn đọng (giữ nguyên API Contract v1.0.0):

1. **Khôi phục & phát tiếp audio HTTP sau khi chuyển tab (`ResourceViewer.tsx` & `ExamAttemptPage.tsx`)**:
   - Khi `AudioPlaylistPane` (hoặc `ExamAudioStimulus`) mount lại trong lúc `activeAudioId` đang hoạt động nhưng thiếu `currentStreamUrl` cục bộ, `useEffect` tự động gọi lại `requestAccess(assetId, { action: 'view' })` (không lưu URL tạm vào cache bền vững), khôi phục chính xác `el.currentTime` từ `useMediaStore.positionsByAssetId` trong `onLoadedMetadata` rồi tiếp tục phát nếu `isPlaying === true`.
   - Nút **Phát/Tạm dừng** (`handleTogglePlayButton`) kiểm tra: nếu ở `http` mode mà chưa có `currentStreamUrl` thì gọi `requestAccess` trước khi phát thay vì chỉ `togglePlay()`.
   - Thẻ `<audio>` chỉ render khi `isCurrentActive && Boolean(currentStreamUrl)` → đảm bảo tối đa **1 nguồn phát duy nhất** trên toàn trang. Khi `requestAccess` trả `403`, gọi `stopAll()` gỡ ngay `<audio>` và hiển thị màn hình mất quyền.
2. **Rút gọn trạng thái lưu nháp trên header phòng thi 390px (`ExamAttemptPage.tsx`)**:
   - Trên `< sm` hiển thị **`1/10 · Đã lưu`** (trên `sm:` vẫn giữ đầy đủ `Đã trả lời 1/10 câu · Lưu nháp lúc HH:MM:SS`).

### Số liệu kiểm thử thực tế (Vite `VITE_API_MODE=http` + Playwright phục vụ WAV PCM 20s hỗ trợ HTTP Range 206, viewport 390×844)

| Bước kiểm tra | Số thẻ `<audio>` | `paused` | `currentTime` | Kết quả |
| --- | --- | --- | --- | --- |
| 1. Chọn **Track 10**, nghe ~2s | `1` | `false` | `1.963s / 20s` | Đạt |
| 2. Đổi sang **Tài liệu PDF** → quay lại **Audio nghe** (~1.6s) | `1` | `false` | `3.457s / 20s` | Đạt (giữ Track 10, `currentTime` tiếp tục tăng) |
| 3. Bấm **Tạm dừng** | `1` | `true` | `3.554s` | Đạt |
| 4. Bấm **Phát audio** lại (~1.3s) | `1` | `false` | `4.858s` | Đạt (`currentTime` tăng đều +1.30s) |
| 5. Đổi sang **Checklist & Ghi chú** (1s) → quay lại **Audio nghe** | `1` | `false` | `6.373s` | Đạt (phát liền mạch) |
| 6. Thu hồi quyền `requestAccess` trả `403` → quay lại **Audio nghe** | `0` | — | — | Đạt (chặn phát & hiển thị thông báo 403) |
| 7. Phòng thi 390px: chọn đáp án A → chuyển **Part 7** | — | — | — | Đạt (`1/10 · Đã lưu`, `scrollW === clientW`, không cắt chữ) |

