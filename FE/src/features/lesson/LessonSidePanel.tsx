import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  CheckCircle2,
  Circle,
  Clock,
  ListChecks,
  ListTree,
  Plus,
  StickyNote,
  Trash2,
} from 'lucide-react'
import type { Activity, Lesson, Mark, MarkInput, Outline } from '@/api/types'
import { formatActivityTypeLabel, formatDuration, formatPercent } from '@/lib/format'
import { Badge, Button, ProgressBar } from '@/components/ui/Primitives'
import { cn } from '@/lib/cn'

type SideTab = 'checklist' | 'outline' | 'notes'

interface LessonSidePanelProps {
  lesson: Lesson
  outline?: Outline
  marks: Mark[]
  activeActivityId: string
  canReorder: boolean
  currentPdfPage?: number
  onSelectActivity: (activityId: string) => void
  onToggleActivityComplete: (activity: Activity) => void
  onToggleLessonManualComplete: () => void
  onMoveActivity: (activityId: string, newIndex: number) => void
  onCreateMark: (input: MarkInput) => void
  onDeleteMark: (markId: string) => void
  onJumpToMark: (mark: Mark) => void
}

export function LessonSidePanel({
  lesson,
  outline,
  marks,
  activeActivityId,
  canReorder,
  currentPdfPage,
  onSelectActivity,
  onToggleActivityComplete,
  onToggleLessonManualComplete,
  onMoveActivity,
  onCreateMark,
  onDeleteMark,
  onJumpToMark,
}: LessonSidePanelProps) {
  const [tab, setTab] = useState<SideTab>('checklist')
  const [noteBody, setNoteBody] = useState('')
  const [noteKind, setNoteKind] = useState<MarkInput['kind']>('note')
  const [noteLabel, setNoteLabel] = useState('')

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault()
    if (!noteBody.trim()) return
    onCreateMark({
      kind: noteKind,
      lessonId: lesson.id,
      activityId: activeActivityId,
      page: currentPdfPage,
      body: noteBody.trim(),
      labels: noteLabel
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    })
    setNoteBody('')
    setNoteLabel('')
  }

  return (
    <div className="flex h-full flex-col bg-[var(--bg-surface)]">
      {/* Side Panel Tabs */}
      <div
        role="tablist"
        aria-label="Công cụ bài học"
        className="grid grid-cols-3 border-b border-[var(--border-default)] p-1.5 gap-1 bg-[var(--bg-muted)]/40"
      >
        {(
          [
            { id: 'checklist', label: 'Checklist', icon: ListChecks },
            { id: 'outline', label: 'Mục lục', icon: ListTree },
            { id: 'notes', label: `Ghi chú (${marks.length})`, icon: StickyNote },
          ] as const
        ).map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              role="tab"
              aria-selected={tab === item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition-colors cursor-pointer',
                tab === item.id
                  ? 'bg-[var(--bg-surface)] text-[var(--brand-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          )
        })}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {tab === 'checklist' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5 space-y-2.5">
              <ProgressBar
                percent={lesson.progress.percent}
                label={
                  <>
                    <span className="font-medium text-[var(--text-secondary)]">
                      Tiến độ bài học ({lesson.progress.done}/{lesson.progress.total})
                    </span>
                    <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                      {formatPercent(lesson.progress.percent)}
                    </span>
                  </>
                }
              />
              {lesson.allowManual && (
                <Button
                  size="sm"
                  variant={lesson.progress.percent === 100 ? 'outline' : 'secondary'}
                  className="w-full justify-center"
                  onClick={onToggleLessonManualComplete}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {lesson.progress.percent === 100
                    ? 'Mở lại bài học'
                    : 'Đánh dấu hoàn thành bài'}
                </Button>
              )}
            </div>

            {canReorder && (
              <p className="text-[11px] text-[var(--brand-primary)] bg-[var(--brand-primary-soft)] rounded-lg px-3 py-1.5">
                Quyền chủ khóa: Bạn có thể đổi thứ tự hoạt động bên dưới (R42).
              </p>
            )}

            <div className="space-y-2">
              {lesson.activities.map((act, idx) => {
                const selected = act.id === activeActivityId
                return (
                  <div
                    key={act.id}
                    className={cn(
                      'rounded-xl border p-3 transition-colors',
                      selected
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/50'
                        : 'border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]',
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => onToggleActivityComplete(act)}
                        aria-label={
                          act.completed
                            ? `Bỏ đánh dấu hoàn thành ${act.title}`
                            : `Đánh dấu hoàn thành ${act.title}`
                        }
                        className="inline-flex h-8 w-8 -ml-1.5 -mt-1 shrink-0 items-center justify-center rounded-full hover:bg-[var(--bg-muted)] cursor-pointer"
                      >
                        {act.completed ? (
                          <CheckCircle2 className="h-4.5 w-4.5 text-[var(--status-success)]" />
                        ) : (
                          <Circle className="h-4.5 w-4.5 text-[var(--text-muted)] hover:text-[var(--brand-primary)]" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectActivity(act.id)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="text-sm font-semibold text-[var(--text-primary)] break-words">
                          {act.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                          <Badge tone={act.required ? 'brand' : 'neutral'} className="text-[10px] py-0">
                            {act.required ? 'Bắt buộc' : 'Tùy chọn'}
                          </Badge>
                          <span>{formatActivityTypeLabel(act.type)}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-0.5 font-mono-num">
                            <Clock className="h-3 w-3" />
                            {formatDuration(act.estimatedSeconds)}
                          </span>
                          {act.actualSeconds > 0 && (
                            <span className="font-mono-num text-[var(--brand-primary)]">
                              (Thực tế: {formatDuration(act.actualSeconds)})
                            </span>
                          )}
                        </div>
                      </button>

                      {canReorder && lesson.activities.length > 1 && (
                        <div className="flex flex-col gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onMoveActivity(act.id, idx - 1)}
                            aria-label={`Đưa ${act.title} lên trên`}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === lesson.activities.length - 1}
                            onClick={() => onMoveActivity(act.id, idx + 1)}
                            aria-label={`Đưa ${act.title} xuống dưới`}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {tab === 'outline' && (
          <div className="space-y-4">
            {!outline ? (
              <p className="text-xs text-[var(--text-muted)]">Đang tải mục lục khóa học...</p>
            ) : (
              outline.chapters.map((ch) => (
                <div key={ch.id} className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    {ch.title}
                  </p>
                  {ch.lessons.map((ls) => {
                    const current = ls.id === lesson.id
                    return (
                      <Link
                        key={ls.id}
                        to={`/lessons/${ls.id}`}
                        className={cn(
                          'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors',
                          current
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] font-semibold text-[var(--brand-primary)]'
                            : 'border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)]',
                        )}
                      >
                        <span className="truncate" title={ls.title}>
                          {ls.title}
                        </span>
                        <span className="font-mono-num shrink-0 text-[11px] text-[var(--text-muted)]">
                          {formatPercent(ls.progress.percent)}
                        </span>
                      </Link>
                    )
                  })}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'notes' && (
          <div className="space-y-4">
            <form onSubmit={handleSubmitNote} className="space-y-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
              <div className="flex items-center justify-between gap-2">
                <select
                  value={noteKind}
                  onChange={(e) => setNoteKind(e.target.value as MarkInput['kind'])}
                  aria-label="Loại ghi chú"
                  className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                >
                  <option value="note">Ghi chú bài học</option>
                  <option value="bookmark">Đánh dấu trang/mốc</option>
                  <option value="review">Cần ôn lại</option>
                  <option value="difficult">Đoạn khó nghe</option>
                </select>
                {currentPdfPage && (
                  <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                    Gắn trang {currentPdfPage}
                  </span>
                )}
              </div>

              <textarea
                rows={3}
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Ghi lại cấu trúc ngữ pháp, từ mới hoặc lưu ý..."
                className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-primary)] focus:outline-none"
              />

              <input
                type="text"
                value={noteLabel}
                onChange={(e) => setNoteLabel(e.target.value)}
                placeholder="Nhãn (phân cách bằng dấu phẩy, VD: part 1, cần ôn)"
                className="h-8 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
              />

              <Button type="submit" size="sm" className="w-full justify-center" disabled={!noteBody.trim()}>
                <Plus className="h-3.5 w-3.5" />
                Lưu ghi chú cá nhân
              </Button>
            </form>

            {marks.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                Chưa có ghi chú nào cho bài học này.
              </p>
            ) : (
              <div className="space-y-2">
                {marks.map((mark) => (
                  <div
                    key={mark.id}
                    className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 text-xs space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onJumpToMark(mark)}
                        className="inline-flex items-center gap-1 font-medium text-[var(--brand-primary)] hover:underline cursor-pointer"
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                        {mark.page ? `Mở trang ${mark.page}` : 'Mở hoạt động liên quan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMark(mark.id)}
                        aria-label="Xóa ghi chú"
                        className="text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="text-[var(--text-primary)] whitespace-pre-wrap">{mark.body}</p>
                    {mark.labels.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {mark.labels.map((lb) => (
                          <Badge key={lb} tone="neutral" className="text-[10px] py-0">
                            #{lb}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

