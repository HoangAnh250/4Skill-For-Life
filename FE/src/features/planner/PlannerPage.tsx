import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  RefreshCw,
} from 'lucide-react'
import { learningService } from '@/api/service'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

export function PlannerPage() {
  const [selectedDay, setSelectedDay] = useState<string>('all')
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

  const rescheduleMutation = useMutation({
    mutationFn: ({ id, days }: { id: string; days: number }) =>
      learningService.rescheduleReview(id, {
        dueAt: new Date(Date.now() + days * 86_400_000).toISOString(),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['reviews'] })
      pushToast({ tone: 'success', title: 'Đã dời lịch ôn tập' })
    },
  })

  if (plannerQuery.isLoading || reviewsQuery.isLoading) {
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
  const courseMap = new Map((coursesQuery.data ?? []).map((c) => [c.id, c]))

  // Build 7-day calendar strip starting today
  const next7Days = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date()
    d.setDate(d.getDate() + i)
    const iso = d.toISOString().slice(0, 10)
    const dayLabel = d.toLocaleDateString('vi-VN', { weekday: 'short' })
    const num = d.getDate()
    const count = tasks.filter((t) => t.scheduledAt.slice(0, 10) === iso).length
    return { iso, dayLabel, num, count, isToday: i === 0 }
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
            Đồng bộ tự động từ kế hoạch từng khóa học. Bạn có thể chọn ngày để xem buổi học hoặc dời lịch ôn.
          </p>
        </div>

        <Link to="/courses">
          <Button variant="outline" size="sm">
            Chỉnh kế hoạch trong khóa học
          </Button>
        </Link>
      </div>

      {/* 7-Day Selector Strip */}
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
                  {day.count > 0 ? `${day.count} buổi` : 'Trống'}
                </p>
              </button>
            )
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* Scheduled Lesson Sessions */}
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
              description="Bạn có thể xem toàn tuần hoặc mở một khóa học để tự học thêm bài mới."
              action={
                selectedDay !== 'all' ? (
                  <Button variant="secondary" onClick={() => setSelectedDay('all')}>
                    Xem cả tuần
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-3">
              {visibleTasks.map((task) => {
                const course = courseMap.get(task.courseId)
                const dt = new Date(task.scheduledAt)
                return (
                  <Card
                    key={`${task.lessonId}-${task.scheduledAt}`}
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

                    <Link to={`/lessons/${task.lessonId}`} className="shrink-0">
                      <Button size="sm" variant={task.done ? 'outline' : 'secondary'}>
                        {task.done ? 'Xem lại' : 'Vào học'}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </Card>
                )
              })}
            </div>
          )}
        </section>

        {/* Spaced Repetition Reviews */}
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
                      Hẹn: {new Date(rev.dueAt).toLocaleDateString('vi-VN')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => rescheduleMutation.mutate({ id: rev.id, days: 1 })}
                        className="rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--text-secondary)] hover:text-[var(--brand-primary)] cursor-pointer"
                      >
                        Dời +1 ngày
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
    </div>
  )
}
