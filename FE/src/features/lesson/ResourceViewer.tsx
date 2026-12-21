import { useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileCheck2,
  FileQuestion,
  FileText,
  Headphones,
  Info,
  Moon,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Sun,
  Video,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { learningService } from '@/api/service'
import { isApiError, type Access, type Activity, type Resource } from '@/api/types'
import { formatClock } from '@/lib/format'
import { useMediaStore } from '@/stores/useMediaStore'
import { useUiStore } from '@/stores/useUiStore'
import { Badge, Button } from '@/components/ui/Primitives'
import {
  DictationPane,
  InteractiveActivityLaunchPane,
  SpeakingPane,
  WritingPane,
} from './SkillPracticePanes'
import { cn } from '@/lib/cn'

export interface ResourceSelection {
  activityId: string
  resourceIndex: number
}

interface ResourceViewerProps {
  activity: Activity
  courseId?: string
  runId?: string | null
  resourceIndex: number
  onSelectResourceIndex: (index: number) => void
  pdfPages: Record<string, number>
  onChangePdfPage: (assetKey: string, page: number) => void
  canDownload: boolean
  onForbidden: (message: string) => void
  onStartActivity?: () => void
  onCompleteActivity?: () => void
}

function classifyPdfBadge(title: string): { label: string; tone: 'success' | 'warning' | 'info' } {
  const lower = title.toLowerCase()
  if (lower.includes('đáp án') || lower.includes('answer') || lower.includes('da_')) {
    return { label: 'Đáp án', tone: 'success' }
  }
  if (lower.includes('đề') || lower.includes('thi') || lower.includes('test')) {
    return { label: 'Đề bài', tone: 'warning' }
  }
  return { label: 'Tài liệu học', tone: 'info' }
}

export function ResourceViewer({
  activity,
  courseId,
  runId,
  resourceIndex,
  onSelectResourceIndex,
  pdfPages,
  onChangePdfPage,
  canDownload,
  onForbidden,
  onStartActivity,
  onCompleteActivity,
}: ResourceViewerProps) {
  // Phase 2 specialized interactive activity panes
  if (activity.type === 'ACT09') {
    return (
      <DictationPane
        activity={activity}
        courseId={courseId}
        runId={runId}
        onStartActivity={onStartActivity}
        onCompleteActivity={onCompleteActivity}
      />
    )
  }

  if (activity.type === 'ACT11') {
    return (
      <SpeakingPane
        activity={activity}
        courseId={courseId}
        runId={runId}
        onStartActivity={onStartActivity}
        onCompleteActivity={onCompleteActivity}
      />
    )
  }

  if (activity.type === 'ACT12') {
    return (
      <WritingPane
        activity={activity}
        courseId={courseId}
        runId={runId}
        onStartActivity={onStartActivity}
        onCompleteActivity={onCompleteActivity}
      />
    )
  }

  if (activity.type === 'ACT08' || activity.type === 'ACT14' || activity.type === 'ACT07') {
    return (
      <InteractiveActivityLaunchPane
        activity={activity}
        courseId={courseId}
        runId={runId}
      />
    )
  }

  const resources = activity.resources ?? []
  const safeIndex = Math.min(Math.max(0, resourceIndex), Math.max(0, resources.length - 1))
  const resource: Resource | undefined = resources[safeIndex]

  // Fallback for activities without resources (e.g. ACT08 Flashcard, ACT11/12/14 in Phase 2)
  if (!resource) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
          <FileText className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold text-[var(--text-primary)]">{activity.title}</h3>
        {activity.text ? (
          <p className="font-reading mt-3 max-w-xl rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 text-sm text-[var(--text-primary)]">
            {activity.text}
          </p>
        ) : (
          <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">
            Hoạt động tương tác ({activity.type}) sẽ có trình luyện tập chuyên sâu ở Đợt 2. Bạn vẫn có thể theo dõi tiến độ và ghi chú tại đây.
          </p>
        )}
      </div>
    )
  }

  if (resource.kind === 'driveVideo' || resource.kind === 'external' || resource.kind === 'youtube') {
    return (
      <DriveOrVideoPane
        activity={activity}
        resource={resource}
        onStartActivity={onStartActivity}
        onCompleteActivity={onCompleteActivity}
      />
    )
  }

  if (resource.kind === 'pdf') {
    const assetKey = resource.assetId ?? `${activity.id}-${safeIndex}`
    const currentPage = pdfPages[assetKey] ?? 1
    return (
      <PdfViewerPane
        activity={activity}
        resources={resources}
        selectedIndex={safeIndex}
        onSelectIndex={onSelectResourceIndex}
        resource={resource}
        page={currentPage}
        onPageChange={(p) => onChangePdfPage(assetKey, p)}
        canDownload={canDownload}
        onForbidden={onForbidden}
      />
    )
  }

  if (resource.kind === 'audio') {
    return (
      <AudioPlaylistPane
        activity={activity}
        resources={resources}
        selectedIndex={safeIndex}
        onSelectIndex={onSelectResourceIndex}
        onForbidden={onForbidden}
        onStartActivity={onStartActivity}
      />
    )
  }

  return (
    <div className="flex h-full items-center justify-center p-8 text-sm text-[var(--text-secondary)]">
      Tài nguyên: {resource.title} ({resource.kind})
    </div>
  )
}

function DriveOrVideoPane({
  activity,
  resource,
  onStartActivity,
  onCompleteActivity,
}: {
  activity: Activity
  resource: Resource
  onStartActivity?: () => void
  onCompleteActivity?: () => void
}) {
  const isDrive = resource.kind === 'driveVideo'
  const externalUrl =
    resource.kind === 'youtube' && resource.youtubeId
      ? `https://www.youtube.com/watch?v=${resource.youtubeId}`
      : resource.url || 'https://drive.google.com'

  return (
    <div className="flex h-full flex-col justify-between p-6 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center justify-center rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-8 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
          <Video className="h-7 w-7" />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <Badge tone="brand">{isDrive ? 'Video Google Drive' : 'Video bài giảng'}</Badge>
          <Badge tone="info">Chế độ mô phỏng</Badge>
        </div>

        <h3 className="mt-3 text-lg font-bold text-[var(--text-primary)]">
          {activity.title} — {resource.title}
        </h3>

        <p className="mt-2 max-w-lg text-sm text-[var(--text-secondary)]">
          {isDrive
            ? 'Video bài giảng này được lưu trên Google Drive và bị giới hạn nhúng trực tiếp. Hãy mở video ở tab mới bằng tài khoản Google đã được cấp quyền.'
            : 'Mở video bài giảng để theo dõi nội dung.'}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <a
            href={externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onStartActivity?.()}
          >
            <Button size="lg">
              <ExternalLink className="h-4 w-4" />
              {isDrive ? 'Mở video trên Google Drive' : 'Mở video ngoài'}
            </Button>
          </a>
          {onCompleteActivity && (
            <Button
              size="lg"
              variant={activity.completed ? 'outline' : 'secondary'}
              onClick={onCompleteActivity}
            >
              <CheckCircle2 className="h-4 w-4" />
              {activity.completed ? 'Đã hoàn thành' : 'Đánh dấu đã xem xong'}
            </Button>
          )}
        </div>

        {isDrive && (
          <div className="mt-6 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 text-left text-xs text-[var(--text-secondary)] space-y-1.5">
            <p className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <Info className="h-4 w-4 text-[var(--status-info)]" />
              Hướng dẫn khi Google Drive báo thiếu quyền xem
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Quyền <strong>Shared</strong> trên 4Skill For Life không tự cấp quyền trên Google Drive.
              </li>
              <li>
                Kiểm tra lại đúng tài khoản Gmail đã đăng nhập trình duyệt (nếu dùng nhiều tài khoản Google).
              </li>
              <li>
                Sau khi xem xong video trên Drive, quay lại đây bấm <strong>Đánh dấu đã xem xong</strong> để ghi nhận tiến độ.
              </li>
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}

function PdfViewerPane({
  activity,
  resources,
  selectedIndex,
  onSelectIndex,
  resource,
  page,
  onPageChange,
  canDownload,
  onForbidden,
}: {
  activity: Activity
  resources: Resource[]
  selectedIndex: number
  onSelectIndex: (index: number) => void
  resource: Resource
  page: number
  onPageChange: (page: number) => void
  canDownload: boolean
  onForbidden: (message: string) => void
}) {
  const [zoom, setZoom] = useState(100)
  const [nightPdf, setNightPdf] = useState(false)
  const [accessState, setAccessState] = useState<{
    loading: boolean
    access: Access | null
    refreshedOnce: boolean
    error: string | null
  }>({ loading: false, access: null, refreshedOnce: false, error: null })
  const pushToast = useUiStore((s) => s.pushToast)

  const totalPages = 6
  const badgeInfo = classifyPdfBadge(resource.title)
  const pdfResources = resources
    .map((r, idx) => ({ r, idx }))
    .filter(({ r }) => r.kind === 'pdf')

  useEffect(() => {
    let cancelled = false
    const assetId = resource.assetId
    if (!assetId) return

    async function fetchAccess(isRetry = false) {
      setAccessState((prev) => ({ ...prev, loading: true, error: null }))
      try {
        const res = await learningService.requestAccess(assetId!, { action: 'view' })
        if (cancelled) return

        const isExpired = res.expiresAt ? new Date(res.expiresAt).getTime() < Date.now() : false
        if (isExpired && !isRetry) {
          pushToast({
            tone: 'warning',
            title: 'Liên kết PDF đã hết hạn',
            description: `Đang tự động xin lại liên kết và giữ nguyên trang ${page}...`,
          })
          const fresh = await learningService.requestAccess(assetId!, { action: 'view' })
          if (!cancelled) {
            setAccessState({ loading: false, access: fresh, refreshedOnce: true, error: null })
          }
          return
        }

        setAccessState({ loading: false, access: res, refreshedOnce: isRetry, error: null })
      } catch (err) {
        if (cancelled) return
        if (isApiError(err) && err.status === 403) {
          onForbidden(err.message)
          return
        }
        setAccessState({
          loading: false,
          access: null,
          refreshedOnce: false,
          error: err instanceof Error ? err.message : 'Không thể xin quyền mở tài liệu PDF.',
        })
      }
    }

    void fetchAccess(false)
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resource.assetId])

  const handleManualRefresh = async () => {
    if (!resource.assetId) return
    setAccessState((prev) => ({ ...prev, loading: true, error: null }))
    try {
      const fresh = await learningService.requestAccess(resource.assetId, { action: 'view' })
      setAccessState({ loading: false, access: fresh, refreshedOnce: true, error: null })
      pushToast({ tone: 'success', title: `Đã làm mới liên kết PDF (giữ trang ${page})` })
    } catch (err) {
      if (isApiError(err) && err.status === 403) {
        onForbidden(err.message)
        return
      }
      setAccessState((prev) => ({
        ...prev,
        loading: false,
        error: err instanceof Error ? err.message : 'Không thể tải lại PDF.',
      }))
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Multi-PDF selector bar (distinguishes Tài liệu / Đề / Đáp án) */}
      {pdfResources.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-default)] bg-[var(--bg-muted)]/50 px-4 py-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] mr-1">
            Tài liệu PDF ({pdfResources.length}):
          </span>
          {pdfResources.map(({ r, idx }) => {
            const b = classifyPdfBadge(r.title)
            const active = idx === selectedIndex
            const Icon = b.tone === 'success' ? FileCheck2 : b.tone === 'warning' ? FileQuestion : FileText
            return (
              <button
                key={`${r.assetId ?? idx}`}
                type="button"
                onClick={() => onSelectIndex(idx)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                    : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{r.title}</span>
                {!active && (
                  <span
                    className={cn(
                      'rounded px-1 py-0.2 text-[10px]',
                      b.tone === 'success'
                        ? 'bg-[var(--status-success-bg)] text-[var(--status-success)]'
                        : b.tone === 'warning'
                          ? 'bg-[var(--status-warning-bg)] text-[var(--status-warning)]'
                          : 'bg-[var(--status-info-bg)] text-[var(--status-info)]',
                    )}
                  >
                    {b.label}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      {/* PDF Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Badge tone={badgeInfo.tone}>{badgeInfo.label}</Badge>
          <span className="truncate font-semibold text-[var(--text-primary)]" title={resource.title}>
            {resource.title}
          </span>
          <Badge tone="info" className="hidden sm:inline-flex">
            Chế độ mô phỏng
          </Badge>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Page Controls */}
          <div className="inline-flex items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)]">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(Math.max(1, page - 1))}
              aria-label="Trang trước"
              className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono-num px-2 text-xs font-medium text-[var(--text-primary)]">
              Trang {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(Math.min(totalPages, page + 1))}
              aria-label="Trang sau"
              className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Zoom */}
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(70, z - 10))}
            aria-label="Thu nhỏ PDF"
            className="rounded-lg border border-[var(--border-default)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono-num w-10 text-center text-[11px] text-[var(--text-secondary)]">
            {zoom}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(150, z + 10))}
            aria-label="Phóng to PDF"
            className="rounded-lg border border-[var(--border-default)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>

          {/* PDF Night Mode (R47) */}
          <button
            type="button"
            onClick={() => setNightPdf((v) => !v)}
            aria-label="Bật/tắt chế độ đêm cho PDF"
            title="Chế độ đêm PDF"
            className={cn(
              'rounded-lg border p-1.5 cursor-pointer transition-colors',
              nightPdf
                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]',
            )}
          >
            {nightPdf ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          {canDownload && (
            <button
              type="button"
              onClick={() =>
                pushToast({
                  tone: 'info',
                  title: 'Tải xuống PDF (mô phỏng)',
                  description: `Đã xin liên kết tải cho "${resource.title}".`,
                })
              }
              aria-label="Tải xuống PDF"
              title="Tải xuống PDF (bạn có quyền download)"
              className="rounded-lg border border-[var(--border-default)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Status notice if refreshed after expiry */}
      {accessState.refreshedOnce && (
        <div className="flex items-center justify-between gap-2 bg-[var(--status-success-bg)] px-4 py-1.5 text-xs text-[var(--status-success)]">
          <span>Đã tự động xin lại liên kết PDF hết hạn và khôi phục đúng trang {page}.</span>
        </div>
      )}

      {/* PDF Canvas */}
      <div
        className={cn(
          'flex-1 overflow-auto p-6 transition-colors',
          nightPdf ? 'bg-[#0f172a]' : 'bg-[var(--bg-muted)]/60',
        )}
      >
        {accessState.loading ? (
          <div className="flex h-64 items-center justify-center text-sm text-[var(--text-secondary)]">
            <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
            Đang xin quyền truy cập tài liệu PDF...
          </div>
        ) : accessState.error ? (
          <div className="mx-auto max-w-md rounded-xl border border-[var(--status-danger)] bg-[var(--bg-surface)] p-6 text-center">
            <AlertCircle className="mx-auto h-7 w-7 text-[var(--status-danger)]" />
            <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">{accessState.error}</p>
            <Button size="sm" variant="outline" className="mt-4" onClick={handleManualRefresh}>
              <RefreshCw className="h-3.5 w-3.5" />
              Xin lại liên kết
            </Button>
          </div>
        ) : (
          <div
            className={cn(
              'mx-auto rounded-xl border shadow-sm transition-all p-8',
              nightPdf
                ? 'border-slate-700 bg-slate-900 text-slate-100'
                : 'border-[var(--border-default)] bg-white text-slate-900',
            )}
            style={{ maxWidth: `${Math.round((680 * zoom) / 100)}px` }}
          >
            <div className="flex items-center justify-between border-b pb-3 text-xs opacity-70">
              <span>{activity.title}</span>
              <span className="font-mono-num">
                Trang {page} / {totalPages}
              </span>
            </div>

            <div className="font-reading mt-6 space-y-4">
              <h4 className="text-lg font-bold">
                {resource.title} — Trang {page}
              </h4>

              {badgeInfo.tone === 'success' ? (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Bản Đáp án chi tiết (phân biệt riêng với Đề bài)
                  </p>
                  <p className="mt-1 opacity-85">
                    Câu {(page - 1) * 2 + 1}: Đáp án đúng <strong>B</strong> — Giải thích cấu trúc ngữ pháp và từ khóa nhận diện.
                  </p>
                  <p className="mt-1 opacity-85">
                    Câu {(page - 1) * 2 + 2}: Đáp án đúng <strong>A</strong> — Đối chiếu chủ ngữ và động từ chia tương ứng.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 text-sm leading-relaxed">
                  <p>
                    Đây là khung xem trước PDF ở <strong>chế độ mô phỏng</strong> (tài liệu PDF thật trên máy chủ không được đóng gói vào FE public theo quy ước bảo mật).
                  </p>
                  <div className="rounded-lg border border-dashed border-current/25 p-4 space-y-2">
                    <p className="font-semibold">
                      Nội dung minh họa trang {page} · {resource.title}
                    </p>
                    <p className="opacity-85">
                      Câu {(page - 1) * 2 + 1}: Quan sát hình ảnh / câu hỏi và chọn phương án chính xác nhất (A, B, C, D).
                    </p>
                    <p className="opacity-85">
                      Câu {(page - 1) * 2 + 2}: Kết hợp Split View với danh sách Audio Track bên cạnh — khi bạn chuyển từ Track 2 sang Track 10, trang PDF số <strong>{page}</strong> này vẫn được giữ nguyên.
                    </p>
                  </div>
                </div>
              )}

              <div className="pt-4 text-[11px] opacity-60 font-mono-num">
                Asset ID: {resource.assetId ?? 'N/A'} · Stream mode: {accessState.access?.mode ?? 'stream'}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function AudioPlaylistPane({
  activity,
  resources,
  selectedIndex,
  onSelectIndex,
  onForbidden,
  onStartActivity,
}: {
  activity: Activity
  resources: Resource[]
  selectedIndex: number
  onSelectIndex: (index: number) => void
  onForbidden: (message: string) => void
  onStartActivity?: () => void
}) {
  const audioResources = resources
    .map((r, idx) => ({ r, idx }))
    .filter(({ r }) => r.kind === 'audio')

  const current = resources[selectedIndex]
  const currentAssetId = current?.assetId ?? `${activity.id}-${selectedIndex}`

  const {
    activeAudioId,
    isPlaying,
    currentSeconds,
    durationSeconds,
    playbackRate,
    selectTrack,
    togglePlay,
    seekTo,
    tick,
    setPlaybackRate,
  } = useMediaStore()

  const isCurrentActive = activeAudioId === currentAssetId

  // Simulated playback tick
  useEffect(() => {
    if (!isPlaying || !isCurrentActive) return
    const timer = window.setInterval(() => {
      tick(0.5)
    }, 500)
    return () => window.clearInterval(timer)
  }, [isPlaying, isCurrentActive, tick])

  const handleSelectAndAccessTrack = async (idx: number, res: Resource, autoPlay = true) => {
    onSelectIndex(idx)
    onStartActivity?.()
    if (res.assetId) {
      try {
        await learningService.requestAccess(res.assetId, { action: 'view' })
      } catch (err) {
        if (isApiError(err) && err.status === 403) {
          useMediaStore.getState().stopAll()
          onForbidden(err.message)
          return
        }
      }
    }
    const id = res.assetId ?? `${activity.id}-${idx}`
    selectTrack(id, res.title, res.durationSeconds ?? 42 + idx * 3, autoPlay)
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--bg-surface)]">
      {/* Player Header */}
      <div className="border-b border-[var(--border-default)] p-5 bg-gradient-to-br from-[var(--bg-surface)] to-[var(--brand-primary-soft)]/50">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Headphones className="h-4 w-4 text-[var(--brand-primary)]" />
            <span className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-primary)]">
              Trình phát Audio ({audioResources.length} tracks)
            </span>
          </div>
          <Badge tone="info">Chế độ mô phỏng · 1 audio / thời điểm</Badge>
        </div>

        <h3 className="mt-2 text-base font-bold text-[var(--text-primary)]">
          {current?.title ?? 'Chọn track để nghe'}
        </h3>

        {/* Scrub bar */}
        <div className="mt-4 space-y-2">
          <input
            type="range"
            min={0}
            max={isCurrentActive ? durationSeconds : 45}
            step={0.5}
            value={isCurrentActive ? currentSeconds : 0}
            onChange={(e) => {
              if (!isCurrentActive && current) {
                void handleSelectAndAccessTrack(selectedIndex, current, false)
              }
              seekTo(Number(e.target.value))
            }}
            aria-label="Thanh tiến trình audio"
            className="w-full accent-[var(--brand-primary)] cursor-pointer"
          />
          <div className="flex items-center justify-between font-mono-num text-xs text-[var(--text-secondary)]">
            <span>{formatClock(isCurrentActive ? currentSeconds : 0)}</span>
            <span>{formatClock(isCurrentActive ? durationSeconds : 45)}</span>
          </div>
        </div>

        {/* Transport Controls */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Button
              size="icon"
              variant="outline"
              aria-label="Tua lùi 5 giây"
              onClick={() => seekTo((isCurrentActive ? currentSeconds : 0) - 5)}
            >
              <RotateCcw className="h-4 w-4" />
            </Button>

            <Button
              size="md"
              onClick={() => {
                if (!isCurrentActive && current) {
                  void handleSelectAndAccessTrack(selectedIndex, current, true)
                } else {
                  togglePlay()
                }
              }}
              aria-label={isCurrentActive && isPlaying ? 'Tạm dừng audio' : 'Phát audio'}
            >
              {isCurrentActive && isPlaying ? (
                <>
                  <Pause className="h-4 w-4" />
                  Tạm dừng
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Phát thử
                </>
              )}
            </Button>

            <Button
              size="icon"
              variant="outline"
              aria-label="Tua tới 5 giây"
              onClick={() => seekTo((isCurrentActive ? currentSeconds : 0) + 5)}
            >
              <RotateCw className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex items-center gap-1">
            {[0.75, 1, 1.25, 1.5].map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setPlaybackRate(rate)}
                className={cn(
                  'font-mono-num rounded-md border px-2 py-1 text-xs font-medium cursor-pointer transition-colors',
                  playbackRate === rate
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                    : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]',
                )}
              >
                {rate}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Track List (Natural Order 1 → 10) */}
      <div className="flex-1 overflow-y-auto p-3">
        <p className="px-2 pb-2 text-xs font-semibold text-[var(--text-muted)]">
          Danh sách track (chuyển track vẫn giữ nguyên trang PDF khi bật Split View)
        </p>
        <div className="space-y-1">
          {audioResources.map(({ r, idx }, order) => {
            const id = r.assetId ?? `${activity.id}-${idx}`
            const selected = idx === selectedIndex
            const playingThis = activeAudioId === id && isPlaying
            return (
              <button
                key={id}
                type="button"
                onClick={() => void handleSelectAndAccessTrack(idx, r, true)}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors cursor-pointer',
                  selected
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                    : 'border-transparent hover:bg-[var(--bg-muted)] text-[var(--text-primary)]',
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--bg-surface)] text-xs font-semibold border border-[var(--border-default)]">
                    {order + 1}
                  </span>
                  <span className="truncate font-medium">{r.title}</span>
                </div>
                <span className="text-xs font-medium">
                  {playingThis ? 'Đang phát...' : selected ? 'Đang chọn' : 'Nghe'}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

