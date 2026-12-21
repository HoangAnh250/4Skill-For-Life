import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Circle,
  Clock,
  LayoutGrid,
  List,
  RefreshCw,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { learningService } from '@/api/service'
import { isApiError, type Course, type PlanInput, type Review } from '@/api/types'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

const WEEKDAYS = [
  { day: 1, label: 'T2' },
  { day: 2, label: 'T3' },
  { day: 3, label: 'T4' },
  { day: 4, label: 'T5' },
  { day: 5, label: 'T6' },
  { day: 6, label: 'T7' },
  { day: 7, label: 'CN' },
]

export function PlannerPage() {
  const [selectedDay, setSelectedDay] = useState<string>('all')
  const [viewMode, setViewMode] = useState<'list' | 'week'>('list')
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null)
  const [rescheduleTarget, setRescheduleTarget] = useState<Review | null>(null)
  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const plannerQuery = useQuery({
    queryKey: ['planner'],
    queryFn: () => learningService.getPlanner(),
  })

  const reviewsQuery = useQuery({
    queryKey: ['reviews'],
    queryFn: () => learningService.listReviews(),
  })

  const coursesQuery = useQuery({
    queryKey: ['courses', { tab: 'all' }],
    queryFn: () => learningService.listCourses({ tab: 'all' }),
  })

  const savePlanMutation = useMutation({
    mutationFn: ({ courseId, input }: { courseId: string; input: PlanInput }) =>
      learningService.savePlan(courseId, input),
    onSuccess: (saved) => {
      queryClient.setQueryData(['plan', saved.courseId], saved)
      void queryClient.invalidateQueries({ queryKey: ['planner'] })
      setEditingCourseId(null)
      pushToast({
        tone: 'success',
        title: 'Đã cập nhật lịch học khóa học',
        description: `Giờ học ${saved.localTime} · Dự kiến hoàn thành ${saved.finishDate ?? 'đang tính'}`,
      })
    },
    onError: (err) => {
      pushToast({
        tone: 'danger',
        title: 'Không thể lưu lịch học',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    },
  })

  const rescheduleMutation = useMutation({
    mutationFn: ({ id, dueAt }: { id: string; dueAt: string }) =>
      learningService.rescheduleReview(id, { dueAt }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['reviews'] })
      setRescheduleTarget(null)
      pushToast({ tone: 'success', title: 'Đã cập nhật thời gian ôn tập' })
    },
  })

  if (plannerQuery.isLoading || reviewsQuery.isLoading || coursesQuery.isLoading) {
    return <PageSkeleton cards={3} />
  }

  if (plannerQuery.isError) {
    return (
      <ErrorState
        message={
          plannerQuery.error instanceof Error
            ? plannerQuery.error.message
            : 'Không thể tải lịch học tập.'
        }
        onRetry={() => void plannerQuery.refetch()}
      />
    )
  }

  const tasks = plannerQuery.data ?? []
  const reviews = reviewsQuery.data ?? []
  const courses = coursesQuery.data ?? []
  const courseMap = new Map(courses.map((c) => [c.id, c]))

  const next7Days = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date()
    d.setDate(d.getDate() + i)
    const iso = d.toISOString().slice(0, 10)
    const dayLabel = d.toLocaleDateString('vi-VN', { weekday: 'short' })
    const num = d.getDate()
    const dayTasks = tasks.filter((t) => t.scheduledAt.slice(0, 10) === iso)
    const dayReviews = reviews.filter((r) => r.dueAt.slice(0, 10) === iso)
    return { iso, dayLabel, num, dayTasks, dayReviews, isToday: i === 0 }
  })

  const visibleTasks =
    selectedDay === 'all'
      ? tasks
      : tasks.filter((t) => t.scheduledAt.slice(0, 10) === selectedDay)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Lịch học tập (Study Planner)
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Chỉnh trực tiếp ngày học, khung giờ, số bài/ngày cho từng khóa và dời lịch ôn tập cách quãng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium cursor-pointer',
                viewMode === 'list'
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <List className="h-3.5 w-3.5" />
              Theo ngày
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium cursor-pointer',
                viewMode === 'week'
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Lưới 7 ngày
            </button>
          </div>

          <Button
            size="sm"
            onClick={() => setEditingCourseId(courses[0]?.id ?? null)}
            disabled={courses.length === 0}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Chỉnh lịch học khóa
          </Button>
        </div>
      </div>

      {/* Course Plans Quick Bar */}
      {courses.length > 0 && (
        <Card className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
              <CalendarRange className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
              Thiết lập lịch nhanh theo khóa học
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              Bấm vào khóa để đổi thứ trong tuần, giờ học & nhịp học
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {courses.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setEditingCourseId(c.id)}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)] hover:text-[var(--brand-primary)] transition-colors cursor-pointer"
              >
                <span>{c.title}</span>
                <SlidersHorizontal className="h-3 w-3 opacity-70" />
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* VIEW MODE: 7-DAY WEEKLY GRID */}
      {viewMode === 'week' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-7">
          {next7Days.map((day) => (
            <Card
              key={day.iso}
              className={cn(
                'p-4 flex flex-col gap-3 min-h-[240px]',
                day.isToday && 'border-[var(--brand-primary)] ring-1 ring-[var(--brand-primary)]',
              )}
            >
              <div className="flex items-center justify-between border-b border-[var(--border-default)] pb-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                    {day.isToday ? 'Hôm nay' : day.dayLabel}
                  </p>
                  <p className="font-mono-num text-lg font-bold text-[var(--text-primary)]">
                    {day.num}/{day.iso.slice(5, 7)}
                  </p>
                </div>
                <Badge tone={day.dayTasks.length > 0 ? 'brand' : 'neutral'}>
                  {day.dayTasks.length}
                </Badge>
              </div>

              <div className="space-y-2 flex-1">
                {day.dayTasks.length === 0 && day.dayReviews.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] pt-2">Ngày nghỉ</p>
                ) : (
                  <>
                    {day.dayTasks.map((t, idx) => (
                      <Link
                        key={`${t.lessonId}-${idx}`}
                        to={`/lessons/${t.lessonId}`}
                        className="block rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-2.5 hover:border-[var(--brand-primary)] transition-colors"
                      >
                        <p className="font-mono-num text-[11px] font-semibold text-[var(--brand-primary)]">
                          {new Date(t.scheduledAt).toLocaleTimeString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                        <p className="mt-0.5 text-xs font-bold text-[var(--text-primary)] line-clamp-2">
                          {t.title}
                        </p>
                      </Link>
                    ))}
                    {day.dayReviews.map((rev) => (
                      <button
                        key={rev.id}
                        type="button"
                        onClick={() => setRescheduleTarget(rev)}
                        className="w-full text-left rounded-2xl border border-[var(--status-warning)]/35 bg-[var(--status-warning-bg)]/60 p-2 text-[11px] cursor-pointer hover:border-[var(--status-warning)]"
                      >
                        <span className="font-bold text-[var(--status-warning)]">Ôn tập:</span>{' '}
                        <span className="text-[var(--text-primary)] line-clamp-1">{rev.title}</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        /* VIEW MODE: DAY STRIP + LIST + REVIEWS */
        <>
          <Card className="p-4">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedDay('all')}
                className={cn(
                  'shrink-0 rounded-2xl border px-4 py-3 text-center text-xs font-semibold transition-all cursor-pointer',
                  selectedDay === 'all'
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white shadow-sm'
                    : 'border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)]',
                )}
              >
                <div>Cả tuần</div>
                <div className="font-mono-num mt-1 text-base font-bold">{tasks.length}</div>
              </button>

              {next7Days.map((day) => {
                const active = selectedDay === day.iso
                return (
                  <button
                    key={day.iso}
                    type="button"
                    onClick={() => setSelectedDay(day.iso)}
                    className={cn(
                      'min-w-[84px] flex-1 rounded-2xl border px-3 py-3 text-center transition-all cursor-pointer',
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white shadow-sm'
                        : 'border-[var(--border-default)] bg-[var(--bg-canvas)]/70 text-[var(--text-primary)] hover:border-[var(--brand-primary)]',
                    )}
                  >
                    <p className={cn('text-[11px] font-medium', active ? 'text-white/85' : 'text-[var(--text-muted)]')}>
                      {day.isToday ? 'Hôm nay' : day.dayLabel}
                    </p>
                    <p className="font-mono-num mt-0.5 text-lg font-bold">{day.num}</p>
                    <p className={cn('mt-0.5 text-[11px]', active ? 'text-white/90' : 'text-[var(--brand-primary)]')}>
                      {day.dayTasks.length > 0 ? `${day.dayTasks.length} buổi` : 'Trống'}
                    </p>
                  </button>
                )
              })}
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <section className="space-y-3.5">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-5 w-5 text-[var(--brand-primary)]" />
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Buổi học theo lịch ({visibleTasks.length})
                </h2>
              </div>

              {visibleTasks.length === 0 ? (
                <EmptyState
                  title="Không có buổi học nào trong ngày đã chọn"
                  description="Bấm Chỉnh lịch học khóa để chọn ngày học trong tuần hoặc xem toàn tuần."
                  action={
                    <div className="flex gap-2">
                      {selectedDay !== 'all' && (
                        <Button variant="outline" onClick={() => setSelectedDay('all')}>
                          Xem cả tuần
                        </Button>
                      )}
                      {courses[0] && (
                        <Button onClick={() => setEditingCourseId(courses[0].id)}>
                          Chỉnh lịch học
                        </Button>
                      )}
                    </div>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {visibleTasks.map((task, idx) => {
                    const course = courseMap.get(task.courseId)
                    const dt = new Date(task.scheduledAt)
                    return (
                      <Card
                        key={`${task.lessonId}-${task.scheduledAt}-${idx}`}
                        interactive
                        className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          {task.done ? (
                            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-success)]" />
                          ) : (
                            <Circle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--brand-primary)]" />
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge tone="brand">{course?.title ?? 'Khóa học'}</Badge>
                              <span className="inline-flex items-center gap-1 font-mono-num text-xs text-[var(--text-muted)]">
                                <Clock className="h-3.5 w-3.5" />
                                {dt.toLocaleDateString('vi-VN')} ·{' '}
                                {dt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                            <p className="mt-1.5 font-bold text-[var(--text-primary)] truncate">
                              {task.title}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingCourseId(task.courseId)}
                          >
                            Đổi lịch
                          </Button>
                          <Link to={`/lessons/${task.lessonId}`}>
                            <Button size="sm" variant={task.done ? 'outline' : 'secondary'}>
                              {task.done ? 'Xem lại' : 'Vào học'}
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </div>
                      </Card>
                    )
                  })}
                </div>
              )}
            </section>

            {/* Spaced Repetition Reviews with Custom Date Picker */}
            <section className="space-y-3.5">
              <div className="flex items-center gap-2">
                <RefreshCw className="h-5 w-5 text-[var(--brand-primary)]" />
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Ôn tập cách quãng ({reviews.length})
                </h2>
              </div>

              <Card className="p-5 space-y-3">
                {reviews.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[var(--text-muted)]">
                    Chưa có mục ôn tập nào đến hạn.
                  </p>
                ) : (
                  reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)]/70 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Badge tone={rev.kind === 'question' ? 'danger' : 'secondary'}>
                            {rev.kind === 'question' ? 'Câu sai' : rev.kind === 'card' ? 'Flashcard' : 'Bài học'}
                          </Badge>
                          <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                            {rev.title}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                        <span className="font-mono-num">
                          Hẹn: {new Date(rev.dueAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRescheduleTarget(rev)}
                            className="rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
                          >
                            Chọn ngày/giờ
                          </button>
                          <Link
                            to={rev.kind === 'question' ? '/practice' : '/flashcards'}
                            className="font-semibold text-[var(--brand-primary)] hover:underline"
                          >
                            Ôn ngay →
                          </Link>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </Card>
            </section>
          </div>
        </>
      )}

      {/* Full Inline Course Plan Editor Modal */}
      {editingCourseId && (
        <CoursePlanEditorModal
          courses={courses}
          courseId={editingCourseId}
          onChangeCourse={setEditingCourseId}
          saving={savePlanMutation.isPending}
          onClose={() => setEditingCourseId(null)}
          onSave={(courseId, input) => savePlanMutation.mutate({ courseId, input })}
        />
      )}

      {/* Custom Date/Time Picker Modal for Rescheduling a Review */}
      {rescheduleTarget && (
        <ReviewRescheduleModal
          review={rescheduleTarget}
          saving={rescheduleMutation.isPending}
          onClose={() => setRescheduleTarget(null)}
          onSave={(dueAt) => rescheduleMutation.mutate({ id: rescheduleTarget.id, dueAt })}
        />
      )}
    </div>
  )
}

function CoursePlanEditorModal({
  courses,
  courseId,
  onChangeCourse,
  saving,
  onClose,
  onSave,
}: {
  courses: Course[]
  courseId: string
  onChangeCourse: (id: string) => void
  saving: boolean
  onClose: () => void
  onSave: (courseId: string, input: PlanInput) => void
}) {
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10))
  const [lessonsPerDay, setLessonsPerDay] = useState(1)
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5])
  const [localTime, setLocalTime] = useState('20:00')
  const [catchUp, setCatchUp] = useState(true)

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
  })

  useEffect(() => {
    const plan = planQuery.data
    if (plan) {
      setStartDate(plan.startDate)
      setLessonsPerDay(plan.lessonsPerDay)
      setWeekdays(plan.weekdays)
      setLocalTime(plan.localTime)
      setCatchUp(plan.catchUp)
    } else if (plan === null) {
      setStartDate(new Date().toISOString().slice(0, 10))
      setLessonsPerDay(1)
      setWeekdays([1, 2, 3, 4, 5])
      setLocalTime('20:00')
      setCatchUp(true)
    }
  }, [planQuery.data, courseId])

  const toggleDay = (day: number) => {
    setWeekdays((prev) =>
      prev.includes(day)
        ? prev.length > 1
          ? prev.filter((d) => d !== day)
          : prev
        : [...prev, day].sort(),
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/45 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Chỉnh lịch học khóa học"
        className="relative z-10 w-full max-w-md rounded-[26px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Chỉnh lịch học theo khóa
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Lịch tuần trên Study Planner sẽ cập nhật ngay sau khi lưu.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            onSave(courseId, { startDate, lessonsPerDay, weekdays, localTime, catchUp })
          }}
        >
          <label className="block space-y-1 text-xs font-medium text-[var(--text-secondary)]">
            Chọn khóa học
            <select
              value={courseId}
              onChange={(e) => onChangeCourse(e.target.value)}
              className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
              Ngày bắt đầu
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
              Giờ học mỗi buổi
              <input
                type="time"
                value={localTime}
                onChange={(e) => setLocalTime(e.target.value)}
                required
                className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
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
              className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Các ngày học trong tuần
            </span>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((w) => {
                const active = weekdays.includes(w.day)
                return (
                  <button
                    key={w.day}
                    type="button"
                    onClick={() => toggleDay(w.day)}
                    className={cn(
                      'rounded-xl border py-2 text-xs font-bold transition-colors cursor-pointer',
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                        : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]',
                    )}
                  >
                    {w.label}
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
            Đề xuất học bù khi bỏ lỡ buổi học (R60)
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving || planQuery.isLoading}>
              {saving ? 'Đang lưu...' : 'Lưu lịch học'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

function ReviewRescheduleModal({
  review,
  saving,
  onClose,
  onSave,
}: {
  review: Review
  saving: boolean
  onClose: () => void
  onSave: (dueAtIso: string) => void
}) {
  const initialDate = new Date(review.dueAt)
  const [dateStr, setDateStr] = useState(initialDate.toISOString().slice(0, 10))
  const [timeStr, setTimeStr] = useState(
    `${String(initialDate.getHours()).padStart(2, '0')}:${String(initialDate.getMinutes()).padStart(2, '0')}`,
  )

  const quickShift = (days: number) => {
    const d = new Date(Date.now() + days * 86_400_000)
    onSave(d.toISOString())
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/45 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Đổi lịch ôn tập"
        className="relative z-10 w-full max-w-sm rounded-[26px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">Đổi lịch ôn tập</h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)] line-clamp-2">
              {review.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => quickShift(0)}>
            Hôm nay
          </Button>
          <Button size="sm" variant="secondary" onClick={() => quickShift(1)}>
            Ngày mai (+1)
          </Button>
          <Button size="sm" variant="secondary" onClick={() => quickShift(3)}>
            +3 ngày
          </Button>
          <Button size="sm" variant="secondary" onClick={() => quickShift(7)}>
            +1 tuần
          </Button>
        </div>

        <form
          className="space-y-3 border-t border-[var(--border-default)] pt-3"
          onSubmit={(e) => {
            e.preventDefault()
            const dt = new Date(`${dateStr}T${timeStr}:00`)
            if (!Number.isNaN(dt.getTime())) {
              onSave(dt.toISOString())
            }
          }}
        >
          <div className="grid grid-cols-2 gap-2.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Ngày ôn
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                required
                className="mt-1 h-9.5 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Giờ ôn
              <input
                type="time"
                value={timeStr}
                onChange={(e) => setTimeStr(e.target.value)}
                required
                className="mt-1 h-9.5 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)]"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu giờ ôn'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
