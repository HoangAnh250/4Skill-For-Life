import type { ActivityType, Course, Visibility, Widget } from '@/api/types'

export function formatPercent(percent: number | null | undefined): string {
  if (percent === null || percent === undefined) {
    return 'Chưa có dữ liệu'
  }
  return `${Math.round(percent)}%`
}

export function formatScore(scorePercent: number | null | undefined): string {
  if (scorePercent === null || scorePercent === undefined) {
    return 'Chưa có điểm'
  }
  return `${Math.round(scorePercent)}%`
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return 'Chưa có'
  if (seconds < 60) return `${seconds} giây`
  const mins = Math.floor(seconds / 60)
  const hrs = Math.floor(mins / 60)
  const remMins = mins % 60
  if (hrs > 0) {
    return remMins > 0 ? `${hrs}g ${remMins}p` : `${hrs} giờ`
  }
  return `${mins} phút`
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** Decimal SI units (1 GB = 1,000,000,000 bytes, matching Cloudflare R2 & OpenAPI contract R29) */
export function formatBytes(bytes: number): string {
  const safe = Math.max(0, bytes)
  if (safe < 1_000) return `${safe} B`
  const kb = safe / 1_000
  if (kb < 1_000) return `${kb.toFixed(1)} KB`
  const mb = kb / 1_000
  if (mb < 1_000) return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`
  const gb = mb / 1_000
  return `${Number.isInteger(gb) ? gb : gb.toFixed(2)} GB`
}

/** Quota percentage that never falsely rounds up to 100% while free space remains */
export function formatQuotaPercent(usedBytes: number, limitBytes: number): {
  rawPercent: number
  label: string
} {
  if (limitBytes <= 0) return { rawPercent: 0, label: '0%' }
  const exact = Math.max(0, Math.min(100, (usedBytes / limitBytes) * 100))
  if (usedBytes >= limitBytes) return { rawPercent: 100, label: '100%' }
  if (exact >= 99) {
    const floored = Math.min(99.9, Math.floor(exact * 10) / 10)
    return { rawPercent: floored, label: `${floored.toFixed(1).replace('.', ',')}%` }
  }
  const rounded = Math.round(exact)
  return { rawPercent: rounded, label: `${rounded}%` }
}

export function formatTemplateLabel(template?: Course['template']): string {
  switch (template) {
    case 'dayBased':
      return 'Theo ngày'
    case 'skillBased':
      return 'Theo kỹ năng'
    case 'practice':
      return 'Luyện tập'
    case 'examPreparation':
      return 'Luyện đề'
    case 'vocabulary':
      return 'Từ vựng'
    case 'custom':
      return 'Tùy chỉnh'
    default:
      return 'Tiêu chuẩn'
  }
}

export function formatVisibilityLabel(visibility: Visibility): string {
  switch (visibility) {
    case 'private':
      return 'Riêng tư'
    case 'shared':
      return 'Được chia sẻ'
    case 'public':
      return 'Công khai'
  }
}

export function formatActivityTypeLabel(type: ActivityType): string {
  const map: Record<ActivityType, string> = {
    ACT01: 'Video bài giảng',
    ACT02: 'Audio luyện nghe',
    ACT03: 'Tài liệu PDF',
    ACT04: 'Hình ảnh',
    ACT05: 'Văn bản',
    ACT06: 'Liên kết ngoài',
    ACT07: 'Trắc nghiệm Quiz',
    ACT08: 'Flashcard',
    ACT09: 'Nghe chép chính tả',
    ACT10: 'Shadowing',
    ACT11: 'Speaking ghi âm',
    ACT12: 'Writing',
    ACT13: 'Tự luận / Nộp file',
    ACT14: 'Đề thi / Mini Test',
    ACT15: 'Điền từ',
    ACT16: 'Nối câu / từ',
    ACT17: 'Sắp xếp câu',
  }
  return map[type] ?? type
}

export interface WidgetMeta {
  id: Widget
  label: string
  description: string
  defaultVisible: boolean
}

export const ALL_WIDGETS: WidgetMeta[] = [
  { id: 'W05', label: 'Tiếp tục học', description: 'Bài học đang dở để vào học ngay', defaultVisible: true },
  { id: 'W04', label: 'Nhiệm vụ hôm nay', description: 'Danh sách nhiệm vụ từ lộ trình & tự tạo', defaultVisible: true },
  { id: 'W08', label: 'Thẻ cần ôn', description: 'Số thẻ Flashcard đến hạn ôn tập', defaultVisible: true },
  { id: 'W03', label: 'Thời gian học hôm nay', description: 'Tổng thời lượng học thực tế trong ngày', defaultVisible: true },
  { id: 'W16', label: 'Thao tác nhanh', description: 'Lối tắt vào Flashcard, Luyện nghe, Ghi chú', defaultVisible: true },
  { id: 'W01', label: 'Lời chào', description: 'Lời chào cá nhân hóa theo khung giờ', defaultVisible: false },
  { id: 'W02', label: 'Chuỗi ngày học', description: 'Số ngày học liên tiếp', defaultVisible: false },
  { id: 'W06', label: 'Tiến độ khóa học', description: 'Tổng quan tiến độ các khóa đang học', defaultVisible: false },
  { id: 'W07', label: 'Tiến độ từ vựng', description: 'Số từ đã học và đã thuộc', defaultVisible: false },
  { id: 'W09', label: 'Điểm TOEIC mục tiêu', description: 'So sánh điểm hiện tại với mục tiêu', defaultVisible: false },
  { id: 'W11', label: 'Hoạt động tuần', description: 'Thời lượng học 7 ngày gần nhất', defaultVisible: false },
  { id: 'W13', label: 'Kết quả thi gần đây', description: 'Lịch sử các lượt làm đề gần nhất', defaultVisible: false },
  { id: 'W15', label: 'Tài liệu vừa mở', description: 'Truy cập nhanh PDF hoặc audio vừa xem', defaultVisible: false },
  { id: 'W17', label: 'Bài học đề xuất', description: 'Gợi ý bài tiếp theo theo mục tiêu', defaultVisible: false },
  { id: 'W18', label: 'Từ vựng mỗi ngày', description: 'Một từ vựng TOEIC trọng điểm hôm nay', defaultVisible: false },
  { id: 'W19', label: 'Thử thách mỗi ngày', description: 'Câu hỏi ngắn khởi động 2 phút', defaultVisible: false },
  { id: 'W20', label: 'Ghi chú gần đây', description: 'Các ghi chú và đánh dấu mới lưu', defaultVisible: false },
]

export const WIDGET_META_MAP: Record<Widget, WidgetMeta> = ALL_WIDGETS.reduce(
  (acc, item) => {
    acc[item.id] = item
    return acc
  },
  {} as Record<Widget, WidgetMeta>,
)

