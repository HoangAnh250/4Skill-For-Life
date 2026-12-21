import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  ArrowUp,
  ArrowDown,
  BookOpen,
  Clock,
  Layers,
  PlayCircle,
  SlidersHorizontal,
  Sparkles,
  CheckCircle2,
  RotateCcw,
  X,
  Flame,
  Target,
  Bookmark,
  FileText,
  Zap,
  Heart,
  Headphones,
  ClipboardCheck,
  ChevronRight,
} from 'lucide-react'
import { learningService } from '@/api/service'
import type { Course, Layout, Preferences, Tile, TileItem, Widget } from '@/api/types'
import { ALL_WIDGETS, formatPercent, WIDGET_META_MAP } from '@/lib/format'
import { buildSmoothSplinePath, getCourseVisualTheme } from '@/lib/courseVisuals'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

function resolveTargetHref(item: TileItem): string | null {
  if (!item.target || !item.targetId) return null
  switch (item.target) {
    case 'lesson':
      return `/lessons/${item.targetId}`
    case 'course':
      return `/courses/${item.targetId}`
    case 'attempt':
      return `/attempts/${item.targetId}`
    case 'review':
    case 'card':
      return item.targetId ? `/flashcards/${item.targetId}` : '/flashcards'
    case 'mark':
      return `/marks`
    case 'plan':
      return `/planner`
    default:
      return null
  }
}

export function DashboardPage() {
  const [customizerOpen, setCustomizerOpen] = useState(false)
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number>(4)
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

  const dashboardQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => learningService.getDashboard(),
  })

  const coursesQuery = useQuery({
    queryKey: ['courses', { tab: 'all' }],
    queryFn: () => learningService.listCourses({ tab: 'all' }),
  })

  const savePrefsMutation = useMutation({
    mutationFn: (next: Preferences) => learningService.savePreferences(next),
    onMutate: (next) => {
      void queryClient.cancelQueries({ queryKey: ['preferences'] })
      const previous = queryClient.getQueryData<Preferences>(['preferences'])
      queryClient.setQueryData(['preferences'], next)
      return { previous }
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(['preferences'], saved)
      pushToast({ tone: 'success', title: 'Đã lưu bố cục Tổng quan' })
    },
    onError: (err, _next, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(['preferences'], ctx.previous)
      }
      pushToast({
        tone: 'danger',
        title: 'Không thể lưu bố cục',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    },
  })

  const favoriteMutation = useMutation({
    mutationFn: (course: Course) =>
      learningService.setFlags(course.id, {
        favorite: !course.favorite,
        archived: course.archived,
      }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['courses'] })
      pushToast({
        tone: 'success',
        title: updated.favorite ? 'Đã thêm vào Yêu thích' : 'Đã bỏ Yêu thích',
        description: updated.title,
      })
    },
  })

  if (dashboardQuery.isLoading || prefsQuery.isLoading) {
    return <PageSkeleton cards={4} />
  }

  if (dashboardQuery.isError) {
    return (
      <ErrorState
        message={
          dashboardQuery.error instanceof Error
            ? dashboardQuery.error.message
            : 'Không thể tải dữ liệu Tổng quan.'
        }
        onRetry={() => void dashboardQuery.refetch()}
      />
    )
  }

  const tiles = dashboardQuery.data ?? []
  const prefs = prefsQuery.data
  const profile = profileQuery.data
  const courses = coursesQuery.data ?? []
  const tileMap = new Map<Widget, Tile>(tiles.map((t) => [t.widget, t]))

  const orderedLayout: Layout[] =
    prefs?.widgets && prefs.widgets.length > 0
      ? prefs.widgets
      : ALL_WIDGETS.map((w) => ({ widget: w.id, visible: w.defaultVisible }))

  const visibleWidgets = orderedLayout.filter((w) => w.visible)
  const w05Tile = tileMap.get('W05')
  const w08Tile = tileMap.get('W08')
  const w03Tile = tileMap.get('W03')
  const w11Tile = tileMap.get('W11')
  const w16Tile = tileMap.get('W16')

  const showW05 = visibleWidgets.some((w) => w.widget === 'W05')
  const showW08 = visibleWidgets.some((w) => w.widget === 'W08')
  const showW16 = visibleWidgets.some((w) => w.widget === 'W16')

  // Widgets shown in the customizable lower grid (excluding ones already featured in hero/rail)
  const featuredIds = new Set<Widget>(['W05', 'W08', 'W03', 'W16', 'W11'])
  const extraVisibleWidgets = visibleWidgets.filter((w) => !featuredIds.has(w.widget))
  const showW11 = visibleWidgets.some((w) => w.widget === 'W11') || tiles.length > 0

  const handleToggleWidget = (widgetId: Widget) => {
    if (!prefs) return
    const nextWidgets = prefs.widgets.map((w) =>
      w.widget === widgetId ? { ...w, visible: !w.visible } : w,
    )
    savePrefsMutation.mutate({ ...prefs, widgets: nextWidgets })
  }

  const handleMoveWidget = (widgetId: Widget, dir: -1 | 1) => {
    if (!prefs) return
    const list = [...prefs.widgets]
    const idx = list.findIndex((w) => w.widget === widgetId)
    const targetIdx = idx + dir
    if (idx < 0 || targetIdx < 0 || targetIdx >= list.length) return
    const [moved] = list.splice(idx, 1)
    list.splice(targetIdx, 0, moved)
    savePrefsMutation.mutate({ ...prefs, widgets: list })
  }

  const handleResetDefaultLayout = () => {
    if (!prefs) return
    savePrefsMutation.mutate({
      ...prefs,
      widgets: ALL_WIDGETS.map((w) => ({ widget: w.id, visible: w.defaultVisible })),
    })
  }

  const completedCourseLessons = courses.reduce((sum, c) => sum + c.progress.done, 0)
  const dueCardsCount = w08Tile?.items[0]?.value ?? 0
  const todayMins = w03Tile?.items[0]?.value ?? 0

  const weeklyPoints =
    w11Tile?.items && w11Tile.items.length > 0
      ? w11Tile.items.map((it) => ({ label: it.title, actual: it.value ?? 0, target: profile?.dailyMinutes ?? 60 }))
      : [
          { label: 'T2', actual: 35, target: 60 },
          { label: 'T3', actual: 50, target: 60 },
          { label: 'T4', actual: 20, target: 60 },
          { label: 'T5', actual: 45, target: 60 },
          { label: 'T6', actual: 60, target: 60 },
          { label: 'T7', actual: 30, target: 60 },
          { label: 'CN', actual: todayMins, target: 60 },
        ]

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Tổng quan học tập
          </h1>
          <p className="mt-0.5 text-sm font-normal text-[var(--text-secondary)]">
            Tiếp tục mạch học hôm nay hoặc chọn nhanh bộ bài luyện tập.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setCustomizerOpen(true)}>
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Tùy chỉnh ({visibleWidgets.length}/17)
          </Button>
          <Link to="/courses">
            <Button size="sm">
              <BookOpen className="h-3.5 w-3.5" />
              Tất cả khóa học
            </Button>
          </Link>
        </div>
      </div>

      {/* Figma-inspired 2-Column Asymmetric Desktop Layout (works smoothly from 1280/1366px up) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_292px] xl:grid-cols-[minmax(0,1fr)_328px]">
        {/* LEFT MAIN COLUMN */}
        <div className="min-w-0 space-y-7">
          {/* W05 Hero: Tiếp tục học */}
          {showW05 && (
            <section aria-label="Tiếp tục học">
              {w05Tile && w05Tile.items.length > 0 ? (
                <Card
                  className="relative overflow-hidden rounded-[10px] p-6 text-white"
                  style={{
                    background: 'var(--hero-gradient)',
                    borderColor: 'var(--hero-border)',
                    boxShadow: 'var(--hero-shadow)',
                  }}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full blur-3xl opacity-30"
                    style={{ background: '#cdbbff' }}
                  />
                  <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0 space-y-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cdbbff]/50 bg-white/12 px-2.5 py-0.5 text-[11.5px] font-medium text-[#f0eaff]">
                        <PlayCircle className="h-3.5 w-3.5 text-[#cdbbff]" />
                        Tiếp tục học
                      </span>
                      <h2 className="text-[20px] font-semibold leading-snug text-white break-words">
                        {w05Tile.items[0].title}
                      </h2>
                      <p className="text-[13.5px] font-normal text-white/80">
                        {w05Tile.items[0].detail ?? '48 ngày lấy gốc · Nhấn để quay lại đúng bài học gần nhất'}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                      {resolveTargetHref(w05Tile.items[0]) && (
                        <Link to={resolveTargetHref(w05Tile.items[0])!}>
                          <button
                            type="button"
                            className="inline-flex h-10 items-center gap-2 rounded-[6px] bg-white px-4.5 text-sm font-semibold text-[#3b1d8f] hover:bg-[#f0eaff] transition-colors cursor-pointer"
                          >
                            Vào học tiếp
                            <ArrowRight className="h-4 w-4 text-[#3b1d8f]" />
                          </button>
                        </Link>
                      )}
                      <Link to="/lessons/00000000-0000-4000-8000-000000000202">
                        <button
                          type="button"
                          className="inline-flex h-10 items-center gap-2 rounded-[6px] border border-[#cdbbff]/50 bg-[#12072e]/35 px-4 text-sm font-medium text-white hover:bg-[#12072e]/60 transition-colors cursor-pointer"
                        >
                          <Headphones className="h-4 w-4 text-[#cdbbff]" />
                          TOEIC Part 1
                        </button>
                      </Link>
                    </div>
                  </div>
                </Card>
              ) : (
                <EmptyState
                  icon={<Sparkles className="h-6 w-6 text-[var(--brand-primary)]" />}
                  title="Chưa có lịch sử học gần đây"
                  description="Hãy mở một khóa học trong Thư viện hoặc bắt đầu từ lộ trình 48 ngày lấy gốc để theo dõi tiến độ mỗi ngày."
                  action={
                    <Link to="/courses">
                      <Button>
                        <BookOpen className="h-4 w-4" />
                        Khám phá khóa học
                      </Button>
                    </Link>
                  }
                />
              )}
            </section>
          )}

          {/* Figma "Word Sets"-inspired Featured Course Cards Row */}
          {courses.length > 0 && (
            <section aria-label="Khóa học của bạn" className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[19px] font-bold tracking-tight text-[var(--text-primary)]">
                  Khóa học nổi bật
                </h2>
                <Link
                  to="/courses"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-primary)] hover:underline"
                >
                  Xem tất cả ({courses.length})
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {courses.slice(0, 3).map((course) => {
                  const visual = getCourseVisualTheme(course.template)
                  const Icon = visual.Icon
                  return (
                    <Card
                      key={course.id}
                      interactive
                      className="group flex flex-col justify-between p-4.5 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={cn(
                              'flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-default)]',
                              visual.surfaceClass,
                              visual.iconClass,
                            )}
                          >
                            <Icon className="h-4.5 w-4.5" strokeWidth={2} />
                          </div>
                          <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', visual.badgeClass)}>
                            {course.category} · {formatPercent(course.progress.percent)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault()
                            favoriteMutation.mutate(course)
                          }}
                          aria-label={course.favorite ? 'Bỏ yêu thích khóa học' : 'Yêu thích khóa học'}
                          className="flex h-7.5 w-7.5 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--brand-primary)] transition-colors cursor-pointer"
                        >
                          <Heart
                            className={cn(
                              'h-4 w-4',
                              course.favorite && 'fill-[var(--brand-primary)] text-[var(--brand-primary)]',
                            )}
                          />
                        </button>
                      </div>

                      <Link to={`/courses/${course.id}`} className="flex flex-1 flex-col justify-between space-y-3">
                        <h3
                          className="line-clamp-2 text-[17px] font-semibold leading-snug text-[var(--text-primary)] group-hover:text-[var(--brand-primary)] transition-colors"
                          title={course.title}
                        >
                          {course.title}
                        </h3>

                        <div className="flex items-center justify-between text-[13px] font-normal text-[var(--text-muted)] pt-2 border-t border-[var(--border-default)]">
                          <span>{course.progress.done}/{course.progress.total} bài</span>
                          <span className="font-medium text-[var(--brand-primary)] inline-flex items-center gap-1">
                            Mở khóa <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </Link>
                    </Card>
                  )
                })}
              </div>
            </section>
          )}

          {/* Figma "Statistics"-inspired Smooth Spline Chart (W11) */}
          {showW11 && (
            <section aria-label="Thống kê hoạt động tuần" className="space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[19px] font-bold tracking-tight text-[var(--text-primary)]">
                    Thống kê học tập tuần này
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    So sánh thời lượng học thực tế (phút) với nhịp mục tiêu mỗi ngày
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[var(--brand-primary)]" />
                    Thực học
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#9a7ff0]" />
                    Mục tiêu ({profile?.dailyMinutes ?? 60}p)
                  </span>
                </div>
              </div>

              <WeeklySplineChartCard
                points={weeklyPoints}
                hoveredIdx={hoveredDayIdx}
                onHoverIdx={setHoveredDayIdx}
              />
            </section>
          )}

          {/* Customizable Additional Widgets */}
          {extraVisibleWidgets.length > 0 && (
            <section aria-label="Widget tùy chỉnh" className="space-y-3.5">
              <h2 className="text-[19px] font-bold tracking-tight text-[var(--text-primary)]">
                Nhiệm vụ & Gợi ý hôm nay
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {extraVisibleWidgets.map(({ widget }) => (
                  <DashboardWidgetCard key={widget} widgetId={widget} tile={tileMap.get(widget)} />
                ))}
              </div>
            </section>
          )}
        </div>

        {/* RIGHT RAIL (Figma Profile Card + Quick Start Stack) */}
        <aside className="space-y-6">
          {/* Floating Profile & Stats Card */}
          <Card className="relative mt-9 px-6 pb-6 pt-14 text-center overflow-visible">
            {/* Overlapping Avatar — Sovereign Purple Gradient */}
            <div className="absolute -top-9 left-1/2 -translate-x-1/2">
              <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-[var(--bg-surface)] [background:var(--btn-primary-gradient)] text-2xl font-bold text-white shadow-[var(--btn-primary-shadow)]">
                {(profile?.fullName ?? 'M').slice(0, 1).toUpperCase()}
              </div>
            </div>

            <h2 className="text-base font-bold text-[var(--text-primary)] truncate" title={profile?.fullName}>
              {profile?.fullName ?? 'Người học'}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)] truncate">
              {profile?.email ?? 'learner@4skill.local'}
            </p>
            {profile?.level && (
              <div className="mt-2.5 flex justify-center">
                <Badge tone="brand">{profile.level}</Badge>
              </div>
            )}

            {/* 2-Column Bold Counters with Hairline Divider (labels always match displayed metric!) */}
            <div className="mt-5 grid grid-cols-2 divide-x divide-[var(--border-default)] border-t border-[var(--border-default)] pt-4">
              <div className="px-2">
                <p className="text-xs text-[var(--text-muted)]">Hôm nay</p>
                <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--text-primary)]">
                  {todayMins}
                  <span className="ml-0.5 text-xs font-medium text-[var(--text-muted)]">p</span>
                </p>
              </div>
              <div className="px-2">
                <p className="text-xs text-[var(--text-muted)]">
                  {showW08 ? 'Thẻ cần ôn' : 'Bài hoàn thành'}
                </p>
                <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--brand-secondary)]">
                  {showW08 ? dueCardsCount : completedCourseLessons}
                </p>
              </div>
            </div>

            {showW08 && (
              <Link
                to="/flashcards/00000000-0000-4000-8000-000000000603"
                className="mt-4 block"
              >
                <Button variant="secondary" size="sm" className="w-full justify-center">
                  <Layers className="h-3.5 w-3.5" />
                  Ôn ngay {dueCardsCount} thẻ Flashcard
                </Button>
              </Link>
            )}
          </Card>

          {/* Figma "Quick Start" Horizontal Pill Cards (W16) */}
          {showW16 && (
            <section aria-label="Bắt đầu nhanh" className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[18px] font-bold tracking-tight text-[var(--text-primary)]">
                  Bắt đầu nhanh
                </h2>
              </div>

              <div className="space-y-3">
                {(w16Tile?.items ?? [
                  { title: 'Luyện nghe Part 1', detail: '10 audio tracks + PDF', target: 'lesson' as const, targetId: '00000000-0000-4000-8000-000000000202' },
                  { title: 'Ôn Flashcard Day 01', detail: '3 thẻ đến hạn', target: 'lesson' as const, targetId: '00000000-0000-4000-8000-000000000602' },
                  { title: 'Mini Test · Reading', detail: 'Part 7 · 15 phút', target: 'lesson' as const, targetId: '00000000-0000-4000-8000-000000000502' },
                ]).map((item, idx) => {
                  const href = resolveTargetHref(item) ?? '/courses'
                  const palettes = [
                    {
                      cls: 'bg-[#e9f5f1] text-[#1b735c] dark:bg-[#192f28] dark:text-[#7ad6bc]',
                      Icon: Headphones,
                    },
                    {
                      cls: 'bg-[#fdf4e6] text-[#b4690e] dark:bg-[#332717] dark:text-[#f5c77c]',
                      Icon: Layers,
                    },
                    {
                      cls: 'bg-[#edf2fa] text-[#35548f] dark:bg-[#1e2940] dark:text-[#9cbcf6]',
                      Icon: ClipboardCheck,
                    },
                  ]
                  const pal = palettes[idx % palettes.length]
                  const Icon = pal.Icon

                  return (
                    <Link key={`${item.title}-${idx}`} to={href} className="block group">
                      <Card
                        interactive
                        className="flex items-center gap-3.5 p-3.5 hover:translate-x-0.5"
                      >
                        <div
                          className={cn(
                            'flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] transition-colors',
                            pal.cls,
                          )}
                        >
                          <Icon className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand-primary)] transition-colors">
                            {item.title}
                          </p>
                          <p className="truncate text-xs text-[var(--text-muted)]">
                            {item.detail ?? 'Nhấn để mở ngay'}
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--brand-primary)]" />
                      </Card>
                    </Link>
                  )
                })}
              </div>
            </section>
          )}
        </aside>
      </div>

      {/* Widget Customizer Drawer */}
      {customizerOpen && prefs && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={() => setCustomizerOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tùy chỉnh widget Dashboard"
            className="relative z-10 flex h-full w-full max-w-md flex-col bg-[var(--bg-surface)] shadow-2xl border-l border-[var(--border-default)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-default)] px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Tùy chỉnh Tổng quan
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Chọn hiển thị và sắp xếp 17 widget theo tài khoản của bạn.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomizerOpen(false)}
                aria-label="Đóng bảng tùy chỉnh"
                className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2">
              {prefs.widgets.map((entry, idx) => {
                const meta = WIDGET_META_MAP[entry.widget]
                return (
                  <div
                    key={entry.widget}
                    className={cn(
                      'flex items-center justify-between gap-3 rounded-2xl border p-3 transition-colors',
                      entry.visible
                        ? 'border-[var(--brand-primary-tint)] bg-[var(--brand-primary-soft)]/50'
                        : 'border-[var(--border-default)] bg-[var(--bg-surface)]',
                    )}
                  >
                    <label className="flex min-w-0 flex-1 items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={entry.visible}
                        onChange={() => handleToggleWidget(entry.widget)}
                        className="mt-0.5 h-4 w-4 accent-[var(--brand-primary)] cursor-pointer"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--text-primary)]">
                          {meta?.label ?? entry.widget}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">{meta?.description}</p>
                      </div>
                    </label>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveWidget(entry.widget, -1)}
                        aria-label={`Đưa ${meta?.label} lên trên`}
                        className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === prefs.widgets.length - 1}
                        onClick={() => handleMoveWidget(entry.widget, 1)}
                        aria-label={`Đưa ${meta?.label} xuống dưới`}
                        className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="flex items-center justify-between border-t border-[var(--border-default)] px-5 py-3.5">
              <Button variant="ghost" size="sm" onClick={handleResetDefaultLayout}>
                <RotateCcw className="h-3.5 w-3.5" />
                Khôi phục mặc định
              </Button>
              <Button size="sm" onClick={() => setCustomizerOpen(false)}>
                Xong
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function WeeklySplineChartCard({
  points,
  hoveredIdx,
  onHoverIdx,
}: {
  points: Array<{ label: string; actual: number; target: number }>
  hoveredIdx: number
  onHoverIdx: (idx: number) => void
}) {
  const width = 640
  const height = 210
  const padX = 36
  const padTop = 44
  const padBottom = 34
  const maxY = Math.max(80, ...points.map((p) => Math.max(p.actual, p.target)))

  const coordsActual = points.map((p, i) => ({
    x: padX + (i * (width - padX * 2)) / Math.max(1, points.length - 1),
    y: padTop + (1 - p.actual / maxY) * (height - padTop - padBottom),
  }))

  const coordsTarget = points.map((p, i) => ({
    x: padX + (i * (width - padX * 2)) / Math.max(1, points.length - 1),
    y: padTop + (1 - p.target / maxY) * (height - padTop - padBottom),
  }))

  const actualPath = buildSmoothSplinePath(coordsActual)
  const targetPath = buildSmoothSplinePath(coordsTarget)
  const safeIdx = Math.min(Math.max(0, hoveredIdx), points.length - 1)
  const activeCoord = coordsActual[safeIdx]
  const activePoint = points[safeIdx]

  return (
    <Card className="p-5 sm:p-6">
      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[220px] w-full min-w-[440px]"
          role="img"
          aria-label="Biểu đồ thời lượng học 7 ngày gần nhất"
        >
          <defs>
            <linearGradient id="actualFill4sfl" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--brand-primary)" stopOpacity="0.14" />
              <stop offset="100%" stopColor="var(--brand-primary)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal gridlines */}
          {[0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = padTop + (1 - ratio) * (height - padTop - padBottom)
            return (
              <line
                key={ratio}
                x1={padX}
                x2={width - padX}
                y1={y}
                y2={y}
                stroke="var(--border-default)"
                strokeDasharray="4 4"
              />
            )
          })}

          {/* Soft vertical highlight band behind active day */}
          {activeCoord && (
            <rect
              x={activeCoord.x - 18}
              y={padTop - 8}
              width={36}
              height={height - padTop - padBottom + 12}
              rx={12}
              fill="var(--brand-primary-soft)"
              opacity="0.7"
            />
          )}

          {/* Area under actual spline */}
          {coordsActual.length > 1 && (
            <path
              d={`${actualPath} L ${coordsActual[coordsActual.length - 1].x} ${height - padBottom} L ${coordsActual[0].x} ${height - padBottom} Z`}
              fill="url(#actualFill4sfl)"
            />
          )}

          {/* Target smooth reference line (Soft Lavender Violet) */}
          <path
            d={targetPath}
            fill="none"
            stroke="#9a7ff0"
            strokeWidth={2}
            strokeDasharray="6 6"
            opacity="0.75"
          />

          {/* Primary smooth spline (Deep Purple) */}
          <path
            d={actualPath}
            fill="none"
            stroke="var(--brand-primary)"
            strokeWidth={3}
            strokeLinecap="round"
          />

          {/* Interactive day hotspots + X-axis labels */}
          {coordsActual.map((pt, idx) => {
            const isActive = idx === safeIdx
            return (
              <g
                key={points[idx].label}
                onMouseEnter={() => onHoverIdx(idx)}
                onClick={() => onHoverIdx(idx)}
                className="cursor-pointer"
              >
                <rect
                  x={pt.x - 24}
                  y={0}
                  width={48}
                  height={height}
                  fill="transparent"
                />
                {isActive && (
                  <>
                    <circle cx={pt.x} cy={pt.y} r={8} fill="var(--brand-primary)" opacity="0.2" />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={5}
                      fill="#211d2b"
                      stroke="#ffffff"
                      strokeWidth={2.5}
                    />
                  </>
                )}
                <text
                  x={pt.x}
                  y={height - 10}
                  textAnchor="middle"
                  className="text-[11px] font-medium"
                  fill={isActive ? 'var(--text-primary)' : 'var(--text-muted)'}
                >
                  {points[idx].label}
                </text>
              </g>
            )
          })}

          {/* Figma-style Dark Floating Tooltip Pill */}
          {activeCoord && activePoint && (
            <g transform={`translate(${Math.min(width - 96, Math.max(20, activeCoord.x - 42))}, ${Math.max(4, activeCoord.y - 46)})`}>
              <rect
                width={84}
                height={36}
                rx={8}
                fill="#12072e"
                stroke="#cdbbff"
                strokeOpacity="0.55"
              />
              <text
                x={42}
                y={16}
                textAnchor="middle"
                fill="#ffffff"
                className="font-mono-num text-[12px] font-bold"
              >
                {activePoint.actual} phút
              </text>
              <text
                x={42}
                y={29}
                textAnchor="middle"
                fill="#94a3b8"
                className="text-[10px]"
              >
                {activePoint.label} · Mục tiêu {activePoint.target}p
              </text>
            </g>
          )}
        </svg>
      </div>
    </Card>
  )
}

function getWidgetIcon(id: Widget) {
  switch (id) {
    case 'W08':
    case 'W07':
      return <Layers className="h-4 w-4 text-[var(--brand-secondary)]" />
    case 'W03':
      return <Clock className="h-4 w-4 text-[var(--brand-primary)]" />
    case 'W04':
      return <CheckCircle2 className="h-4 w-4 text-[var(--status-success)]" />
    case 'W02':
      return <Flame className="h-4 w-4 text-[var(--status-warning)]" />
    case 'W09':
      return <Target className="h-4 w-4 text-[var(--brand-primary)]" />
    case 'W16':
      return <Zap className="h-4 w-4 text-[var(--status-warning)]" />
    case 'W20':
      return <Bookmark className="h-4 w-4 text-[var(--brand-primary)]" />
    default:
      return <FileText className="h-4 w-4 text-[var(--text-muted)]" />
  }
}

function DashboardWidgetCard({ widgetId, tile }: { widgetId: Widget; tile?: Tile }) {
  const meta = WIDGET_META_MAP[widgetId]
  const items = tile?.items ?? []

  if ((widgetId === 'W02' || widgetId === 'W07') && items[0]) {
    const first = items[0]
    return (
      <Card interactive className="flex flex-col justify-between p-5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
            {getWidgetIcon(widgetId)}
            {meta.label}
          </span>
        </div>
        <div className="mt-4 flex items-baseline gap-2">
          <span className="font-mono-num text-3xl font-bold text-[var(--text-primary)]">
            {first.value ?? 0}
          </span>
          <span className="text-sm text-[var(--text-secondary)]">{first.unit}</span>
        </div>
        <p className="mt-2 text-xs text-[var(--text-muted)]">{meta.description}</p>
      </Card>
    )
  }

  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
          {getWidgetIcon(widgetId)}
          {meta.label}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="mt-4 text-xs text-[var(--text-muted)]">Chưa có dữ liệu cho mục này.</p>
      ) : (
        <ul className="mt-3.5 space-y-2">
          {items.map((item, idx) => {
            const href = resolveTargetHref(item)
            const content = (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)]/70 px-3.5 py-2.5 transition-all hover:border-[var(--brand-primary)] hover:bg-[var(--bg-surface)]">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--text-primary)]" title={item.title}>
                    {item.title}
                  </p>
                  {item.detail && (
                    <p className="truncate text-xs text-[var(--text-muted)]">{item.detail}</p>
                  )}
                </div>
                {item.value !== undefined ? (
                  <span className="font-mono-num shrink-0 text-xs font-semibold text-[var(--brand-primary)]">
                    {item.value}
                    {item.unit ? ` ${item.unit}` : ''}
                  </span>
                ) : href ? (
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                ) : null}
              </div>
            )

            return (
              <li key={`${item.title}-${idx}`}>
                {href ? <Link to={href}>{content}</Link> : content}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
