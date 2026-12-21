import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  ArrowRight,
  BookOpen,
  Crown,
  Eye,
  Globe,
  Heart,
  Lock,
  Search,
  Users,
  X,
} from 'lucide-react'
import { learningService } from '@/api/service'
import type { Course, CourseTab, Skill } from '@/api/types'
import {
  formatPercent,
  formatTemplateLabel,
  formatVisibilityLabel,
} from '@/lib/format'
import { isCourseOwner } from '@/lib/permissions'
import { getCourseVisualTheme } from '@/lib/courseVisuals'
import { Badge, Button, Card, ProgressBar } from '@/components/ui/Primitives'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

const TABS: Array<{ id: CourseTab; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'owned', label: 'Khóa của tôi' },
  { id: 'learning', label: 'Đang học' },
  { id: 'completed', label: 'Đã hoàn thành' },
  { id: 'shared', label: 'Được chia sẻ' },
  { id: 'public', label: 'Công khai' },
  { id: 'favorite', label: 'Yêu thích' },
  { id: 'archived', label: 'Đã lưu trữ' },
]

const SKILLS: Array<{ id: Skill | ''; label: string }> = [
  { id: '', label: 'Mọi kỹ năng' },
  { id: 'listening', label: 'Listening' },
  { id: 'reading', label: 'Reading' },
  { id: 'speaking', label: 'Speaking' },
  { id: 'writing', label: 'Writing' },
]

export function CourseLibraryPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [tab, setTab] = useState<CourseTab>('all')
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '')
  const [skill, setSkill] = useState<Skill | ''>('')
  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  useEffect(() => {
    const qParam = searchParams.get('q')
    if (qParam !== null && qParam !== search) {
      setSearch(qParam)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const profileQuery = useQuery({
    queryKey: ['profile'],
    queryFn: () => learningService.getProfile(),
  })

  const coursesQuery = useQuery({
    queryKey: ['courses', { tab, q: search, skill }],
    queryFn: () =>
      learningService.listCourses({
        tab,
        q: search.trim() || undefined,
        skill: skill || undefined,
      }),
  })

  const flagsMutation = useMutation({
    mutationFn: ({
      courseId,
      favorite,
      archived,
    }: {
      courseId: string
      favorite: boolean
      archived: boolean
    }) => learningService.setFlags(courseId, { favorite, archived }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['courses'] })
      void queryClient.invalidateQueries({ queryKey: ['outline', updated.id] })
      pushToast({
        tone: 'success',
        title: 'Đã cập nhật trạng thái khóa học',
        description: updated.title,
      })
    },
    onError: (err) => {
      pushToast({
        tone: 'danger',
        title: 'Không thể cập nhật khóa học',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    },
  })

  const clearFilters = () => {
    setTab('all')
    setSearch('')
    setSkill('')
    setSearchParams({})
  }

  const courses = coursesQuery.data ?? []
  // Identify the focal "recently active / primary" course to anchor the eye
  const featuredCourseId =
    tab === 'all' && !search.trim() && !skill
      ? (courses.find((c) => (c.progress.percent ?? 0) > 0 && (c.progress.percent ?? 0) < 100)?.id ??
        courses[0]?.id)
      : undefined

  return (
    <div className="space-y-6">
      {/* Page Header — clear typography hierarchy + course count */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              Thư viện khóa học
            </h1>
            {!coursesQuery.isLoading && (
              <span className="font-mono-num text-sm font-medium text-[var(--text-muted)]">
                ({courses.length})
              </span>
            )}
          </div>
          <p className="text-sm font-normal text-[var(--text-secondary)]">
            Chọn bất kỳ khóa học hoặc bài học nào để luyện tập theo nhịp riêng của bạn.
          </p>
        </div>

        <Link to="/courses/new/edit">
          <Button size="md">+ Tạo khóa học mới</Button>
        </Link>
      </div>

      {/* Minimalist Filter Bar — clean underline tabs + crisp 8px input + 6px buttons */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên khóa, danh mục hoặc tác giả..."
              aria-label="Tìm kiếm khóa học"
              className="h-9.5 w-full rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] pl-9.5 pr-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-primary)] focus:outline-none transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setSearchParams({})
                }}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Lọc theo kỹ năng">
            {SKILLS.map((s) => (
              <button
                key={s.id || 'all'}
                type="button"
                onClick={() => setSkill(s.id)}
                className={cn(
                  'rounded-[6px] border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  skill === s.id
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                    : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Clean Underline Tab Strip (zero pill overload, single-row horizontal scroll on mobile) */}
        <div
          role="tablist"
          aria-label="Nhóm khóa học"
          className="flex items-center gap-1 overflow-x-auto whitespace-nowrap border-b border-[var(--border-default)]"
        >
          {TABS.map((t) => {
            const active = tab === t.id
            return (
              <button
                key={t.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  'relative shrink-0 px-3 py-2 text-[13px] font-medium transition-colors cursor-pointer',
                  active
                    ? 'text-[var(--brand-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {t.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-1 bottom-0 h-[2px] rounded-t-full"
                    style={{ background: 'linear-gradient(90deg, #3b1d8f, #cdbbff)' }}
                  />
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Course Grid */}
      {coursesQuery.isLoading ? (
        <PageSkeleton cards={6} />
      ) : coursesQuery.isError ? (
        <ErrorState
          message={
            coursesQuery.error instanceof Error
              ? coursesQuery.error.message
              : 'Không thể tải danh sách khóa học.'
          }
          onRetry={() => void coursesQuery.refetch()}
        />
      ) : courses.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6 text-[var(--text-muted)]" />}
          title="Chưa có khóa học nào phù hợp"
          description={
            search || skill || tab !== 'all'
              ? 'Thử xóa bớt bộ lọc hoặc đổi từ khóa để xem toàn bộ khóa học hiện có.'
              : 'Thư viện đang trống. Bạn có thể tạo khóa học mới hoặc nhờ bạn bè chia sẻ khóa học.'
          }
          action={
            search || skill || tab !== 'all' ? (
              <Button variant="outline" onClick={clearFilters}>
                Xóa bộ lọc
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              isOwner={isCourseOwner(course, profileQuery.data)}
              isFeatured={course.id === featuredCourseId}
              onToggleFavorite={() =>
                flagsMutation.mutate({
                  courseId: course.id,
                  favorite: !course.favorite,
                  archived: course.archived,
                })
              }
              onToggleArchive={() =>
                flagsMutation.mutate({
                  courseId: course.id,
                  favorite: course.favorite,
                  archived: !course.archived,
                })
              }
            />
          ))}
        </div>
      )}
    </div>
  )
}

function CourseCard({
  course,
  isOwner,
  isFeatured,
  onToggleFavorite,
  onToggleArchive,
}: {
  course: Course
  isOwner: boolean
  isFeatured: boolean
  onToggleFavorite: () => void
  onToggleArchive: () => void
}) {
  const visual = getCourseVisualTheme(course.template)
  const VisualIcon = visual.Icon
  const VisibilityIcon =
    course.visibility === 'private'
      ? Lock
      : course.visibility === 'public'
        ? Globe
        : Users

  return (
    <Card
      interactive
      className={cn(
        'group flex h-full flex-col justify-between overflow-hidden',
        isFeatured && 'border-[var(--border-strong)] shadow-[var(--shadow-featured)]',
      )}
    >
      {/* Subtle 3px luminous gradient hairline ONLY on featured course for instant visual anchor */}
      {isFeatured && (
        <div
          className="h-[3px] w-full"
          style={{ background: 'linear-gradient(90deg, #3b1d8f, #9333ea, #cdbbff)' }}
        />
      )}

      <div className="flex flex-1 flex-col justify-between p-5">
        <div className="space-y-3.5">
          {/* Compact Top Row: Small Skill Icon + Category/Template Pills + Quiet Action Icons */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-default)]',
                  visual.surfaceClass,
                  visual.iconClass,
                )}
              >
                <VisualIcon className="h-4.5 w-4.5" strokeWidth={2} />
              </div>

              <div className="flex items-center gap-1.5 min-w-0">
                <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', visual.badgeClass)}>
                  {course.category}
                </span>
                <span className="truncate text-[12px] font-normal text-[var(--text-muted)]">
                  · {formatTemplateLabel(course.template)}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onToggleFavorite}
                aria-label={course.favorite ? 'Bỏ yêu thích khóa học' : 'Đánh dấu yêu thích khóa học'}
                title={course.favorite ? 'Bỏ yêu thích' : 'Yêu thích'}
                className="flex h-7.5 w-7.5 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--brand-primary)] transition-colors cursor-pointer"
              >
                <Heart
                  className={cn(
                    'h-4 w-4',
                    course.favorite && 'fill-[var(--brand-primary)] text-[var(--brand-primary)]',
                  )}
                />
              </button>
              <button
                type="button"
                onClick={onToggleArchive}
                aria-label={course.archived ? 'Bỏ lưu trữ khóa học' : 'Lưu trữ khóa học'}
                title={course.archived ? 'Bỏ lưu trữ' : 'Lưu trữ'}
                className={cn(
                  'flex h-7.5 w-7.5 items-center justify-center rounded-[6px] transition-colors cursor-pointer',
                  course.archived
                    ? 'bg-[var(--bg-muted)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                <Archive className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Primary Focal Point: Course Title (17.5px semibold) */}
          <div className="space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <Link to={`/courses/${course.id}`} className="block min-w-0">
                <h2
                  className="line-clamp-2 text-[17.5px] font-semibold leading-snug tracking-[-0.01em] text-[var(--text-primary)] group-hover:text-[var(--brand-primary)] transition-colors"
                  title={course.title}
                >
                  {course.title}
                </h2>
              </Link>
              {isFeatured && (
                <Badge tone="brand" className="mt-0.5 shrink-0">
                  Gần nhất
                </Badge>
              )}
            </div>

            {/* Quiet Secondary Metadata (13px regular — NO bold clutter) */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-normal text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1">
                <VisibilityIcon className="h-3.5 w-3.5" />
                {formatVisibilityLabel(course.visibility)}
              </span>
              <span>·</span>
              <span className="truncate" title={course.owner.fullName}>
                {course.owner.fullName}
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                {isOwner ? (
                  <>
                    <Crown className="h-3 w-3 text-[var(--brand-primary)]" />
                    Chủ khóa
                  </>
                ) : (
                  <>
                    <Eye className="h-3 w-3" />
                    Viewer
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Progress + Differentiated Action Footer */}
        <div className="mt-5 space-y-3.5 pt-3.5 border-t border-[var(--border-default)]">
          <ProgressBar
            percent={course.progress.percent}
            label={
              <>
                <span className="text-[12.5px] font-normal text-[var(--text-secondary)]">
                  {course.progress.done}/{course.progress.total} bài hoàn thành
                </span>
                <span className="font-mono-num text-[12.5px] font-medium text-[var(--text-primary)]">
                  {formatPercent(course.progress.percent)}
                </span>
              </>
            }
          />

          <Link to={`/courses/${course.id}`} className="block">
            {isFeatured ? (
              <Button size="sm" className="w-full justify-center">
                Tiếp tục khóa này
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <div className="flex items-center justify-between rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-canvas)]/70 px-3 py-1.5 text-[13px] font-medium text-[var(--text-secondary)] group-hover:border-[var(--brand-primary-tint)] group-hover:text-[var(--brand-primary)] transition-colors">
                <span>Mở khóa học</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            )}
          </Link>
        </div>
      </div>
    </Card>
  )
}
