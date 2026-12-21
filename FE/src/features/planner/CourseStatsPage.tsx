import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Clock,
  GitCompare,
  Layers,
  Target,
} from 'lucide-react'
import { learningService } from '@/api/service'
import { formatDuration, formatPercent } from '@/lib/format'
import { buildSmoothSplinePath } from '@/lib/courseVisuals'
import { Button, Card, ProgressRing } from '@/components/ui/Primitives'
import { ErrorState, PageSkeleton } from '@/components/feedback/StateViews'

export function CourseStatsPage() {
  const { courseId = '' } = useParams()
  const [selectedRunA, setSelectedRunA] = useState<string>('')
  const [compareRunB, setCompareRunB] = useState<string>('')

  const outlineQuery = useQuery({
    queryKey: ['outline', courseId],
    queryFn: () => learningService.getOutline(courseId),
    enabled: Boolean(courseId),
  })

  const runsQuery = useQuery({
    queryKey: ['runs', courseId],
    queryFn: () => learningService.listRuns(courseId),
    enabled: Boolean(courseId),
  })

  const runs = runsQuery.data ?? []
  const effectiveRunA = selectedRunA || runs[0]?.id

  const statsAQuery = useQuery({
    queryKey: ['course-stats', courseId, effectiveRunA],
    queryFn: () => learningService.courseStats(courseId, effectiveRunA || undefined),
    enabled: Boolean(courseId),
  })

  const statsBQuery = useQuery({
    queryKey: ['course-stats', courseId, compareRunB],
    queryFn: () => learningService.courseStats(courseId, compareRunB),
    enabled: Boolean(courseId && compareRunB && compareRunB !== effectiveRunA),
  })

  if (outlineQuery.isLoading || statsAQuery.isLoading) {
    return <PageSkeleton cards={4} />
  }

  if (outlineQuery.isError || statsAQuery.isError) {
    const err = outlineQuery.error ?? statsAQuery.error
    return (
      <ErrorState
        message={err instanceof Error ? err.message : 'Không thể tải thống kê khóa học.'}
        onRetry={() => void statsAQuery.refetch()}
      />
    )
  }

  const course = outlineQuery.data!.course
  const stats = statsAQuery.data!
  const statsB = statsBQuery.data

  // Build spline coordinates for study duration series
  const width = 620
  const height = 180
  const padX = 32
  const padY = 26
  const maxSec = Math.max(1800, ...stats.series.map((p) => p.seconds))
  const pts = stats.series.map((p, i) => ({
    x: padX + (i * (width - padX * 2)) / Math.max(1, stats.series.length - 1),
    y: padY + (1 - p.seconds / maxSec) * (height - padY * 2 - 18),
    day: p.day.slice(5),
    mins: Math.round(p.seconds / 60),
  }))
  const path = buildSmoothSplinePath(pts)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/courses/${courseId}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay về {course.title}
        </Link>

        {/* Run Selector & Compare 2 Runs */}
        {runs.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={effectiveRunA ?? ''}
              onChange={(e) => setSelectedRunA(e.target.value)}
              aria-label="Chọn lượt học chính"
              className="h-9 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 text-xs text-[var(--text-primary)]"
            >
              {runs.map((r, idx) => (
                <option key={r.id} value={r.id}>
                  Lượt {runs.length - idx} ({new Date(r.startedAt).toLocaleDateString('vi-VN')})
                </option>
              ))}
            </select>

            {runs.length > 1 && (
              <select
                value={compareRunB}
                onChange={(e) => setCompareRunB(e.target.value)}
                aria-label="So sánh với lượt học khác"
                className="h-9 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 text-xs text-[var(--text-primary)]"
              >
                <option value="">So sánh với lượt khác...</option>
                {runs
                  .filter((r) => r.id !== effectiveRunA)
                  .map((r, idx) => (
                    <option key={r.id} value={r.id}>
                      Đối chiếu: {new Date(r.startedAt).toLocaleDateString('vi-VN')} (#{idx + 1})
                    </option>
                  ))}
              </select>
            )}
          </div>
        )}
      </div>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Tổng kết & Thống kê · {course.title}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Theo dõi tiến độ, thời gian học, tỷ lệ chính xác, câu cần ôn và so sánh giữa các lượt học lại (R52, R61).
        </p>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5 flex items-center gap-4">
          <ProgressRing percent={stats.progress.percent} size={64} strokeWidth={6} />
          <div>
            <p className="text-xs text-[var(--text-muted)]">Tiến độ lượt này</p>
            <p className="font-mono-num text-lg font-bold text-[var(--text-primary)]">
              {stats.progress.done}/{stats.progress.total} bài
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {formatPercent(stats.progress.percent)}
            </p>
          </div>
        </Card>

        <Card className="p-5 space-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            <Clock className="h-4 w-4 text-[var(--brand-primary)]" />
            Tổng thời gian học
          </span>
          <p className="font-mono-num text-2xl font-bold text-[var(--text-primary)]">
            {formatDuration(stats.seconds)}
          </p>
          {statsB && (
            <p className="text-xs text-[var(--brand-primary)]">
              Lượt đối chiếu: {formatDuration(statsB.seconds)}
            </p>
          )}
        </Card>

        <Card className="p-5 space-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            <Target className="h-4 w-4 text-[var(--status-success)]" />
            Tỷ lệ trả lời đúng
          </span>
          <p className="font-mono-num text-2xl font-bold text-[var(--text-primary)]">
            {formatPercent(stats.accuracy)}
          </p>
          {statsB && (
            <p className="text-xs text-[var(--brand-primary)]">
              Lượt đối chiếu: {formatPercent(statsB.accuracy)}
            </p>
          )}
        </Card>

        <Card className="p-5 space-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            <Layers className="h-4 w-4 text-[var(--brand-secondary)]" />
            Từ vựng & Điểm đầu/cuối
          </span>
          <p className="font-mono-num text-2xl font-bold text-[var(--text-primary)]">
            {stats.words} từ
          </p>
          {stats.entryScore !== undefined && stats.finalScore !== undefined && (
            <p className="font-mono-num text-xs text-[var(--status-success)] font-medium">
              Đầu vào {stats.entryScore} → Cuối khóa {stats.finalScore}
            </p>
          )}
        </Card>
      </div>

      {/* Run-to-Run Comparison Banner */}
      {statsB && (
        <Card className="border-[var(--brand-primary-tint)] bg-[var(--brand-primary-soft)]/50 p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--brand-primary)]">
            <GitCompare className="h-4 w-4" />
            So sánh trực tiếp 2 lượt học
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 text-sm">
            <div className="rounded-2xl bg-[var(--bg-surface)] p-3.5">
              <p className="text-xs text-[var(--text-muted)]">Hoàn thành</p>
              <p className="font-mono-num mt-1 font-bold">
                {formatPercent(stats.progress.percent)} vs {formatPercent(statsB.progress.percent)}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--bg-surface)] p-3.5">
              <p className="text-xs text-[var(--text-muted)]">Thời gian học</p>
              <p className="font-mono-num mt-1 font-bold">
                {formatDuration(stats.seconds)} vs {formatDuration(statsB.seconds)}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--bg-surface)] p-3.5">
              <p className="text-xs text-[var(--text-muted)]">Tỷ lệ chính xác</p>
              <p className="font-mono-num mt-1 font-bold">
                {formatPercent(stats.accuracy)} vs {formatPercent(statsB.accuracy)}
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Progress Chart + Wrong Questions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Card className="p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <BarChart3 className="h-4 w-4 text-[var(--brand-primary)]" />
              Biểu đồ thời lượng học 7 ngày gần nhất (phút)
            </span>
          </div>
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[190px]">
            <defs>
              <linearGradient id="statsStroke4sfl" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#56ccf2" />
                <stop offset="100%" stopColor="#6355e8" />
              </linearGradient>
            </defs>
            <path d={path} fill="none" stroke="url(#statsStroke4sfl)" strokeWidth={3} strokeLinecap="round" />
            {pts.map((p) => (
              <g key={p.day}>
                <circle cx={p.x} cy={p.y} r={4.5} fill="#6355e8" stroke="#ffffff" strokeWidth={2} />
                <text x={p.x} y={p.y - 10} textAnchor="middle" fill="var(--text-secondary)" className="font-mono-num text-[10px] font-semibold">
                  {p.mins}p
                </text>
                <text x={p.x} y={height - 4} textAnchor="middle" fill="var(--text-muted)" className="text-[10px]">
                  {p.day}
                </text>
              </g>
            ))}
          </svg>
        </Card>

        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <AlertCircle className="h-4 w-4 text-[var(--status-danger)]" />
              Sổ câu sai cần ôn ({stats.wrongQuestions.length})
            </span>
            <Link to="/practice" className="text-xs font-semibold text-[var(--brand-primary)] hover:underline">
              Luyện đề →
            </Link>
          </div>

          {stats.wrongQuestions.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              Chưa ghi nhận câu sai nào trong khóa học này.
            </p>
          ) : (
            <ul className="space-y-2">
              {stats.wrongQuestions.map((wq, i) => (
                <li
                  key={i}
                  className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 py-2.5 text-sm text-[var(--text-primary)]"
                >
                  {wq}
                </li>
              ))}
            </ul>
          )}

          {stats.suggestedCourses.length > 0 && (
            <div className="border-t border-[var(--border-default)] pt-4 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Gợi ý bước tiếp theo
              </p>
              <div className="flex flex-wrap gap-2">
                {stats.suggestedCourses.map((cid) => (
                  <Link key={cid} to={`/courses/${cid}`}>
                    <Button size="sm" variant="secondary">
                      <BookOpen className="h-3.5 w-3.5" />
                      Khám phá khóa tiếp theo
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
