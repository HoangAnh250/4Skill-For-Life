import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  Trash2,
  Upload,
  Youtube,
} from 'lucide-react'
import { sendUpload } from '@/api/upload'
import { API_MODE, learningService } from '@/api/service'
import type { ImportInput, ImportRow } from '@/api/types'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

export function CourseImportPage() {
  const { courseId = '' } = useParams()
  const navigate = useNavigate()
  const pushToast = useUiStore((s) => s.pushToast)

  const [file, setFile] = useState<File>()
  const [kind, setKind] = useState<ImportInput['kind']>('youtubeList')
  const [lessonId, setLessonId] = useState('')
  const [linksText, setLinksText] = useState(
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ\ninvalid-link-need-fix',
  )
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [rows, setRows] = useState<ImportRow[]>([])

  const outlineQuery = useQuery({
    queryKey: ['outline', courseId],
    queryFn: () => learningService.getOutline(courseId),
    enabled: Boolean(courseId),
  })

  const previewMutation = useMutation({
    mutationFn: async () => {
      const targetLesson =
        lessonId || outlineQuery.data?.chapters[0]?.lessons[0]?.id || ''
      const links =
        kind === 'youtubeList' || kind === 'playlist'
          ? linksText
              .split('\n')
              .map((l) => l.trim())
              .filter(Boolean)
          : undefined
      let assetId: string | undefined
      if (!links && API_MODE === 'http') {
        if (!file) throw new Error('Vui lòng chọn tệp để nhập.')
        const upload = await learningService.prepareUpload(courseId, {
          displayName: file.name,
          originalName: file.name,
          relativePath: file.name,
          folderId: null,
          mimeType: ({
            csv: 'text/csv',
            pdf: 'application/pdf',
            xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          }[kind as 'csv' | 'pdf' | 'xlsx']) || file.type,
          bytes: file.size,
        })
        assetId = (await sendUpload(upload, file)).id
      }
      return learningService.previewImport(courseId, {
        assetId,
        kind,
        lessonId: targetLesson,
        links,
      })
    },
    onSuccess: (preview) => {
      setPreviewId(preview.id)
      setRows(preview.rows)
      pushToast({
        tone: 'info',
        title: `Đã tạo bản xem trước (${preview.rows.length} dòng)`,
        description: 'Kiểm tra và sửa các dòng lỗi trước khi xác nhận lưu.',
      })
    },
  })

  const commitMutation = useMutation({
    mutationFn: () => learningService.commitImport(previewId!, { rows }),
    onSuccess: (created) => {
      pushToast({
        tone: 'success',
        title: `Đã nhập thành công ${created.length} hoạt động!`,
      })
      navigate(`/courses/${courseId}/edit`)
    },
  })

  if (outlineQuery.isLoading) return <PageSkeleton cards={2} />

  const lessons =
    outlineQuery.data?.chapters.flatMap((c) => c.lessons) ?? []
  const errorCount = rows.filter((r) => Boolean(r.error)).length

  const updateRow = (idx: number, patch: Partial<ImportRow>) => {
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row
        const next = { ...row, ...patch }
        if (next.url && next.url.startsWith('http')) {
          next.error = undefined
        }
        return next
      }),
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        to={`/courses/${courseId}/edit`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
      >
        <ArrowLeft className="h-4 w-4" />
        Quay về Biên soạn khóa học
      </Link>

      <div>
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">
          Nhập liệu hàng loạt & Xem trước (Import)
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Hỗ trợ danh sách YouTube / Playlist, CSV, XLSX và trích đề từ PDF. Luôn cho kiểm tra & sửa lỗi từng dòng trước khi lưu (R16).
        </p>
      </div>

      <Card className="p-6 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
            Nguồn nhập liệu
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as ImportInput['kind'])
                setFile(undefined)
              }}
              className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)]"
            >
              <option value="youtubeList">Danh sách link YouTube</option>
              <option value="playlist">YouTube Playlist</option>
              <option value="pdf">Trích câu hỏi từ đề PDF (mô phỏng)</option>
              <option value="xlsx">Tệp Excel (.xlsx)</option>
              <option value="csv">Tệp CSV (.csv)</option>
            </select>
          </label>

          <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
            Bài học đích
            <select
              value={lessonId || lessons[0]?.id || ''}
              onChange={(e) => setLessonId(e.target.value)}
              className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)]"
            >
              {lessons.map((ls) => (
                <option key={ls.id} value={ls.id}>
                  {ls.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        {(kind === 'youtubeList' || kind === 'playlist') ? (
          <label className="block space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1">
              <Youtube className="h-4 w-4 text-[var(--status-danger)]" />
              Mỗi dòng 1 liên kết YouTube
            </span>
            <textarea
              rows={4}
              value={linksText}
              onChange={(e) => setLinksText(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5 font-mono-num text-xs"
            />
          </label>
        ) : (
          <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-5 text-center text-xs text-[var(--text-secondary)]">
            <FileSpreadsheet className="mx-auto mb-2 h-6 w-6 text-[var(--brand-primary)]" />
            {API_MODE === 'http' ? (
              <input key={kind} type="file" accept={`.${kind}`} onChange={(e) => setFile(e.target.files?.[0])} />
            ) : (
              <span>Chế độ mô phỏng: Bấm <strong>Phân tích & Xem trước</strong> để tạo mẫu câu hỏi trích từ PDF/Excel kèm dòng lỗi cần kiểm tra.</span>
            )}
          </div>
        )}

        <Button
          onClick={() => previewMutation.mutate()}
          disabled={previewMutation.isPending || lessons.length === 0}
        >
          <Upload className="h-4 w-4" />
          {previewMutation.isPending ? 'Đang phân tích...' : 'Phân tích & Xem trước (previewImport)'}
        </Button>
      </Card>

      {/* Preview Table */}
      {previewId && (
        <Card className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Bản xem trước ({rows.length} dòng)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {errorCount > 0
                  ? `Còn ${errorCount} dòng lỗi — bạn có thể sửa trực tiếp hoặc xóa dòng lỗi trước khi lưu.`
                  : 'Toàn bộ dòng đều hợp lệ, sẵn sàng xác nhận lưu!'}
              </p>
            </div>
            <Badge tone={errorCount > 0 ? 'warning' : 'success'}>
              {errorCount > 0 ? `${errorCount} dòng cần sửa` : 'Sẵn sàng lưu'}
            </Badge>
          </div>

          <div className="space-y-3">
            {rows.map((row, idx) => (
              <div
                key={idx}
                className={cn(
                  'rounded-2xl border p-4 space-y-2.5',
                  row.error
                    ? 'border-[var(--status-danger)] bg-[var(--status-danger-bg)]/40'
                    : 'border-[var(--border-default)] bg-[var(--bg-canvas)]',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={row.title}
                      onChange={(e) => updateRow(idx, { title: e.target.value })}
                      aria-label={`Tiêu đề dòng ${idx + 1}`}
                      className="h-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-semibold"
                    />
                    {row.url !== undefined ? (
                      <input
                        type="text"
                        value={row.url}
                        onChange={(e) => updateRow(idx, { url: e.target.value })}
                        aria-label={`URL dòng ${idx + 1}`}
                        className="h-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 font-mono-num text-xs"
                      />
                    ) : (
                      <div className="flex items-center text-xs text-[var(--text-secondary)]">
                        {row.question ? `Câu hỏi: ${row.question.prompt}` : 'Dòng dữ liệu'}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Xóa dòng này"
                    className="rounded-full p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {row.error && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--status-danger)]">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {row.error}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateRow(idx, {
                          url: row.url !== undefined ? 'https://www.youtube.com/watch?v=fixedDemo01' : undefined,
                          error: undefined,
                        })
                      }
                      className="font-semibold underline cursor-pointer"
                    >
                      Đánh dấu đã sửa
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              disabled={commitMutation.isPending || rows.length === 0 || errorCount > 0}
              onClick={() => commitMutation.mutate()}
            >
              <CheckCircle2 className="h-4 w-4" />
              {commitMutation.isPending ? 'Đang nhập...' : `Xác nhận lưu ${rows.length} mục (commitImport)`}
            </Button>
          </div>
        </Card>
      )}
    </div>
  )
}

