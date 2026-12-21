import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Calendar,
  CheckCircle2,
  Circle,
  Crown,
  Edit3,
  Eye,
  GitBranch,
  LayoutGrid,
  List,
  PlayCircle,
  Share2,
  X,
} from 'lucide-react'
import { learningService } from '@/api/service'
import { isApiError, type LessonSummary, type PlanInput, type Preferences } from '@/api/types'
import {
  formatPercent,
  formatTemplateLabel,
  formatVisibilityLabel,
} from '@/lib/format'
import { canEditCourse, canReorderCourse, formatPermissionLabel, isCourseOwner } from '@/lib/permissions'
import { getCourseVisualTheme } from '@/lib/courseVisuals'
import { Badge, Button, Card, ProgressRing } from '@/components/ui/Primitives'
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  PageSkeleton,
} from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

const WEEKDAY_LABELS = [
  { day: 1, label: 'T2' },
  { day: 2, label: 'T3' },
  { day: 3, label: 'T4' },
  { day: 4, label: 'T5' },
  { day: 5, label: 'T6' },
  { day: 6, label: 'T7' },
  { day: 7, label: 'CN' },
]

export function CourseDetailPage() {
  const { courseId = '' } = useParams()
  const [planModalOpen, setPlanModalOpen] = useState(false)
  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const profileQuery = useQuery({
    queryKey: ['profile'],
    queryFn: () => learningService.getProfile(),
  })

  const prefsQuery = useQuery({
    queryKey: ['preferences'],
    queryFn: () => learningService.getPreferences(),
  })

  const outlineQuery = useQuery({
    queryKey: ['outline', courseId],
    queryFn: () => learningService.getOutline(courseId),
    enabled: Boolean(courseId),
    retry: false,
  })

  const planQuery = useQuery({
    queryKey: ['plan', courseId],
    queryFn: async () => {
      try {
        return await learningService.getPlan(courseId)
      } catch (err) {
        if (isApiError(err) && err.status === 404) return null
        throw err
      }
    },
    enabled: Boolean(courseId),
    retry: false,
  })

  const savePrefsMutation = useMutation({
    mutationFn: (next: Preferences) => learningService.savePreferences(next),
    onSuccess: (saved) => queryClient.setQueryData(['preferences'], saved),
  })

  const savePlanMutation = useMutation({
    mutationFn: (input: PlanInput) => learningService.savePlan(courseId, input),
    onSuccess: (saved) => {
      queryClient.setQueryData(['plan', courseId], saved)
      setPlanModalOpen(false)
      pushToast({
        tone: 'success',
        title: 'Đã lưu kế hoạch học tập',
        description: `Dự kiến hoàn thành: ${saved.finishDate ?? 'Đang tính'}`,
      })
    },
  })

  const moveChapterMutation = useMutation({
    mutationFn: ({ chapterId, index }: { chapterId: string; index: number }) =>
      learningService.moveItem(courseId, {
        kind: 'chapter',
        itemId: chapterId,
        parentId: courseId,
        index,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['outline', courseId] })
      pushToast({ tone: 'success', title: 'Đã cập nhật thứ tự chương' })
    },
  })

  if (outlineQuery.isLoading) {
    return <PageSkeleton cards={3} />
  }

  if (outlineQuery.isError) {
    if (isApiError(outlineQuery.error) && outlineQuery.error.status === 403) {
      return (
        <ForbiddenState
          title="Không có quyền xem khóa học này"
          description={outlineQuery.error.message}
          action={
            <Link to="/courses">
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4" />
                Quay về Thư viện khóa học
              </Button>
            </Link>
          }
        />
      )
    }

    return (
      <ErrorState
        message={
          outlineQuery.error instanceof Error
            ? outlineQuery.error.message
            : 'Không thể tải thông tin khóa học.'
        }
        onRetry={() => void outlineQuery.refetch()}
      />
    )
  }

  const outline = outlineQuery.data!
  const { course, chapters } = outline
  const visual = getCourseVisualTheme(course.template)
  const VisualIcon = visual.Icon
  const owner = isCourseOwner(course, profileQuery.data)
  const canEdit = canEditCourse(course, profileQuery.data)
  const canReorder = canReorderCourse(course, profileQuery.data)

  const allLessons: Array<{ chapterTitle: string; lesson: LessonSummary }> = chapters.flatMap(
    (ch) => ch.lessons.map((lesson) => ({ chapterTitle: ch.title, lesson })),
  )
  const firstOpenLesson =
    allLessons.find((item) => item.lesson.progress.percent !== 100)?.lesson ??
    allLessons[0]?.lesson

  const isDayBased = course.template === 'dayBased'
  const currentView: Preferences['dayView'] =
    isDayBased ? (prefsQuery.data?.dayView ?? 'grid') : 'list'

  const handleChangeView = (view: Preferences['dayView']) => {
    if (!prefsQuery.data) return
    savePrefsMutation.mutate({ ...prefsQuery.data, dayView: view })
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <Link
          to="/courses"
          className="inline-flex items-center gap-1 hover:text-[var(--brand-primary)] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Thư viện khóa học
        </Link>
        <span>/</span>
        <span className="truncate text-[var(--text-primary)] font-medium" title={course.title}>
          {course.title}
        </span>
      </div>

      {/* Course Hero Card with Gradient Accent Icon & Progress Ring */}
      <Card className="p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <div
              className="hidden sm:flex h-16 w-16 shrink-0 items-center justify-center rounded-[20px] text-white shadow-md"
              style={{ background: visual.gradient }}
            >
              <VisualIcon className="h-8 w-8" />
            </div>

            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="brand">{course.category}</Badge>
                <Badge tone="neutral">{formatTemplateLabel(course.template)}</Badge>
                <Badge tone="neutral">{formatVisibilityLabel(course.visibility)}</Badge>
                {owner ? (
                  <Badge tone="success">
                    <Crown className="h-3 w-3" />
                    Chủ khóa (có quyền sắp xếp)
                  </Badge>
                ) : (
                  <Badge tone="info">
                    <Eye className="h-3 w-3" />
                    Quyền: {course.permissions.map(formatPermissionLabel).join(', ')}
                  </Badge>
                )}
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] break-words">
                {course.title}
              </h1>

              <p className="text-sm text-[var(--text-secondary)]">
                Tác giả:{' '}
                <strong className="text-[var(--text-primary)]">{course.owner.fullName}</strong>
                {' · '}
                Mở tự do bất kỳ bài học nào đã xuất bản không cần đợi bài trước.
              </p>
            </div>
          </div>

          {/* Right Progress Ring + CTA Buttons */}
          <div className="flex shrink-0 flex-wrap items-center gap-5 border-t border-[var(--border-default)] pt-4 lg:border-t-0 lg:pt-0">
            <div className="flex items-center gap-3">
              <ProgressRing percent={course.progress.percent} size={68} strokeWidth={6} />
              <div className="text-xs">
                <p className="font-semibold text-[var(--text-primary)]">
                  {course.progress.done}/{course.progress.total} bài
                </p>
                <p className="text-[var(--text-muted)]">
                  {formatPercent(course.progress.percent)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {firstOpenLesson && (
                <Link to={`/lessons/${firstOpenLesson.id}`}>
                  <Button size="lg">
                    <PlayCircle className="h-4 w-4" />
                    {course.progress.done > 0 ? 'Tiếp tục học' : 'Bắt đầu học'}
                  </Button>
                </Link>
              )}
              <Button size="lg" variant="outline" onClick={() => setPlanModalOpen(true)}>
                <Calendar className="h-4 w-4" />
                {planQuery.data ? 'Chỉnh kế hoạch' : 'Lập kế hoạch'}
              </Button>
              <Link to={`/courses/${course.id}/stats`}>
                <Button size="lg" variant="secondary">
                  <BarChart3 className="h-4 w-4" />
                  Thống kê
                </Button>
              </Link>
              {canEdit && (
                <Link to={`/courses/${course.id}/edit`}>
                  <Button size="lg" variant="outline">
                    <Edit3 className="h-4 w-4" />
                    Biên soạn
                  </Button>
                </Link>
              )}
              <Link to={`/courses/${course.id}/sharing`}>
                <Button size="lg" variant="outline">
                  <Share2 className="h-4 w-4" />
                  Chia sẻ
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Study Plan Summary Banner */}
        {planQuery.data && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--brand-primary-tint)] bg-[var(--brand-primary-soft)] px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[var(--text-primary)]">
              <span className="font-semibold text-[var(--brand-primary)]">
                Kế hoạch đang áp dụng
              </span>
              <span>
                Bắt đầu: <strong className="font-mono-num">{planQuery.data.startDate}</strong>
              </span>
              <span>
                Nhịp học: <strong>{planQuery.data.lessonsPerDay} bài/ngày</strong> lúc{' '}
                <strong className="font-mono-num">{planQuery.data.localTime}</strong>
              </span>
              <span>
                Dự kiến xong:{' '}
                <strong className="font-mono-num">
                  {planQuery.data.finishDate ?? 'Chưa xác định'}
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPlanModalOpen(true)}
              className="font-semibold text-[var(--brand-primary)] hover:underline cursor-pointer"
            >
              Thay đổi
            </button>
          </div>
        )}
      </Card>

      {/* View Switcher for Day-based Course */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-bold tracking-tight text-[var(--text-primary)]">
            Nội dung khóa học ({allLessons.length} bài)
          </h2>
          {isDayBased && (
            <p className="text-xs text-[var(--text-muted)]">
              Số ô ngày hiển thị động 100% theo dữ liệu thực tế của khóa học từ API.
            </p>
          )}
        </div>

        {isDayBased && (
          <div className="inline-flex rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] p-1 shadow-xs">
            {(
              [
                { id: 'grid', label: 'Lưới ngày', icon: LayoutGrid },
                { id: 'list', label: 'Danh sách', icon: List },
                { id: 'timeline', label: 'Timeline', icon: GitBranch },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleChangeView(opt.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                    currentView === opt.id
                      ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {opt.label}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Chapters / Lessons */}
      {chapters.length === 0 || allLessons.length === 0 ? (
        <EmptyState
          title="Khóa học chưa có bài học nào"
          description="Khi chủ khóa xuất bản bài học mới, danh sách bài sẽ hiển thị tại đây."
        />
      ) : isDayBased && currentView === 'grid' ? (
        <div className="space-y-5">
          {chapters.map((chapter, chIdx) => (
            <Card key={chapter.id} className="p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-primary)]">
                    Giai đoạn {chIdx + 1}
                  </p>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    {chapter.title}
                  </h3>
                </div>
                {canReorder && chapters.length > 1 && (
                  <div className="flex items-center gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={chIdx === 0}
                      onClick={() => moveChapterMutation.mutate({ chapterId: chapter.id, index: chIdx - 1 })}
                      aria-label="Đưa chương lên trên"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={chIdx === chapters.length - 1}
                      onClick={() => moveChapterMutation.mutate({ chapterId: chapter.id, index: chIdx + 1 })}
                      aria-label="Đưa chương xuống dưới"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {chapter.lessons.map((lesson) => {
                  const done = lesson.progress.percent === 100
                  return (
                    <Link
                      key={lesson.id}
                      to={`/lessons/${lesson.id}`}
                      className={cn(
                        'group flex flex-col justify-between rounded-[24px] border p-4.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md',
                        done
                          ? 'border-[var(--status-success)]/40 bg-[var(--status-success-bg)]/35'
                          : 'border-[var(--border-default)] bg-[var(--bg-canvas)]/60 hover:border-[var(--brand-primary)] hover:bg-[var(--bg-surface)]',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone={done ? 'success' : 'brand'}>
                          {lesson.day ? `Ngày ${String(lesson.day).padStart(2, '0')}` : 'Bài học'}
                        </Badge>
                        {done ? (
                          <CheckCircle2 className="h-4.5 w-4.5 text-[var(--status-success)]" />
                        ) : (
                          <Circle className="h-4.5 w-4.5 text-[var(--text-muted)] group-hover:text-[var(--brand-primary)] transition-colors" />
                        )}
                      </div>
                      <p
                        className="mt-3 line-clamp-2 text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--brand-primary)] transition-colors"
                        title={lesson.title}
                      >
                        {lesson.title}
                      </p>
                      <div className="mt-3 flex items-center justify-between text-xs text-[var(--text-secondary)]">
                        <span>
                          {lesson.progress.done}/{lesson.progress.total} hoạt động
                        </span>
                        <span className="font-mono-num font-semibold">
                          {formatPercent(lesson.progress.percent)}
                        </span>
                      </div>
                    </Link>
                  )
                })}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {chapters.map((chapter, chIdx) => (
            <Card key={chapter.id} className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-muted)]/50 px-6 py-4">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold text-[var(--text-primary)]">
                    {chapter.title}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    {chapter.lessons.length} bài học
                  </p>
                </div>
                {canReorder && (
                  <div className="flex items-center gap-1">
                    <Badge tone="brand" className="mr-1">Quyền chủ khóa</Badge>
                    {chapters.length > 1 && (
                      <>
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={chIdx === 0}
                          onClick={() => moveChapterMutation.mutate({ chapterId: chapter.id, index: chIdx - 1 })}
                          aria-label="Đưa chương lên trên"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={chIdx === chapters.length - 1}
                          onClick={() => moveChapterMutation.mutate({ chapterId: chapter.id, index: chIdx + 1 })}
                          aria-label="Đưa chương xuống dưới"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="divide-y divide-[var(--border-default)]">
                {chapter.lessons.map((lesson) => {
                  const done = lesson.progress.percent === 100
                  return (
                    <Link
                      key={lesson.id}
                      to={`/lessons/${lesson.id}`}
                      className="group flex items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-[var(--bg-muted)]/45"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        {done ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--status-success)]" />
                        ) : (
                          <Circle className="h-5 w-5 shrink-0 text-[var(--text-muted)] group-hover:text-[var(--brand-primary)] transition-colors" />
                        )}
                        <div className="min-w-0">
                          <p
                            className="truncate text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand-primary)] transition-colors"
                            title={lesson.title}
                          >
                            {lesson.title}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {lesson.progress.done}/{lesson.progress.total} hoạt động
                            {' · '}
                            {formatPercent(lesson.progress.percent)}
                            {lesson.allowManual ? ' · Cho phép tự đánh dấu hoàn thành' : ''}
                          </p>
                        </div>
                      </div>

                      <Button size="sm" variant="secondary" tabIndex={-1}>
                        Vào học
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  )
                })}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Plan Modal */}
      {planModalOpen && (
        <PlanModal
          initial={planQuery.data ?? null}
          saving={savePlanMutation.isPending}
          onClose={() => setPlanModalOpen(false)}
          onSubmit={(input) => savePlanMutation.mutate(input)}
        />
      )}
    </div>
  )
}

function PlanModal({
  initial,
  saving,
  onClose,
  onSubmit,
}: {
  initial: PlanInput | null
  saving: boolean
  onClose: () => void
  onSubmit: (input: PlanInput) => void
}) {
  const [startDate, setStartDate] = useState(
    initial?.startDate ?? new Date().toISOString().slice(0, 10),
  )
  const [lessonsPerDay, setLessonsPerDay] = useState(initial?.lessonsPerDay ?? 1)
  const [weekdays, setWeekdays] = useState<number[]>(initial?.weekdays ?? [1, 2, 3, 4, 5])
  const [localTime, setLocalTime] = useState(initial?.localTime ?? '20:00')
  const [catchUp, setCatchUp] = useState(initial?.catchUp ?? true)

  const toggleDay = (day: number) => {
    setWeekdays((prev) =>
      prev.includes(day) ? (prev.length > 1 ? prev.filter((d) => d !== day) : prev) : [...prev, day].sort(),
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/45 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Lập kế hoạch học tập"
        className="relative z-10 w-full max-w-md rounded-[24px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            Kế hoạch học khóa này
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            onSubmit({ startDate, lessonsPerDay, weekdays, localTime, catchUp })
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
              Ngày bắt đầu
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                className="mt-1 h-9 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
              Giờ học dự kiến
              <input
                type="time"
                value={localTime}
                onChange={(e) => setLocalTime(e.target.value)}
                required
                className="mt-1 h-9 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs font-medium text-[var(--text-secondary)]">
            Số bài mỗi ngày
            <input
              type="number"
              min={1}
              max={10}
              value={lessonsPerDay}
              onChange={(e) => setLessonsPerDay(Math.max(1, Number(e.target.value)))}
              className="mt-1 h-9 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Ngày học trong tuần</span>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAY_LABELS.map((item) => {
                const active = weekdays.includes(item.day)
                return (
                  <button
                    key={item.day}
                    type="button"
                    onClick={() => toggleDay(item.day)}
                    className={cn(
                      'rounded-xl border py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                        : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]',
                    )}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={catchUp}
              onChange={(e) => setCatchUp(e.target.checked)}
              className="h-4 w-4 accent-[var(--brand-primary)]"
            />
            Đề xuất lịch học bù nếu bỏ lỡ buổi học (R60)
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu kế hoạch'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
