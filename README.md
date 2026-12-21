# 4Skill-For-Life

Nền tảng học tiếng Anh cá nhân hóa (TOEIC 4 kỹ năng & giao tiếp thực tế).

## Cấu trúc dự án

- `FE/` — Frontend (React + Vite + TypeScript + Tailwind CSS)
- `BE/` — Backend (ASP.NET Core Web API, .NET 10)
- `contracts/` — API Contract OpenAPI 3.1 (`openapi.yaml`, `schema.d.ts`, `client.ts`)
- `handoff/` — Tài liệu màn hình (`SCREENS.md`), dữ liệu mock (`fixtures.json`) và ghi chú tích hợp FE ↔ BE cho Codex ([CONTRACT-NOTES.md](handoff/CONTRACT-NOTES.md))
- [updateformatPractice.md](updateformatPractice.md) — Giải thích chuẩn format đề thi TOEIC 4 kỹ năng (ETS) và bố cục phòng thi FE

## Chạy nhanh Frontend

```bash
cd FE
npm install
npm run dev
```

- **Hỗ trợ thiết bị**: Ưu tiên Desktop/Laptop (R04), đồng thời đã tối ưu responsive cho điện thoại (Bottom Navigation 5 tab, Flashcard vuốt trái/phải, thanh đáy + Bottom Sheet bảng câu hỏi ở Phòng làm đề, và tab chuyển nhanh Audio/PDF/Checklist trong Bài học).
- **Chế độ dữ liệu**: Mặc định FE chạy chế độ Mock (`VITE_API_MODE=mock`). Để ghép Backend ASP.NET Core thật, đặt `VITE_API_MODE=http` trong `FE/.env.local` và xem chi tiết tại [handoff/CONTRACT-NOTES.md](handoff/CONTRACT-NOTES.md).
