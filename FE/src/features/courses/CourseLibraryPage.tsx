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
import { Button, Card, ProgressBar } from '@/components/ui/Primitives'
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[var(--text-primary)]">
            Thư viện khóa học
          </h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Chọn bất kỳ khóa học hoặc bài học nào để luyện tập theo nhịp riêng của bạn.
          </p>
        </div>

        <Link to="/courses/new/edit">
          <Button size="sm">
            + Tạo khóa học mới
          </Button>
        </Link>
      </div>

      {/* Filter Card */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên khóa, danh mục hoặc tác giả..."
              aria-label="Tìm kiếm khóa học"
              className="h-10 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] pl-10 pr-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-primary)] focus:outline-none"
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

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo kỹ năng">
            {SKILLS.map((s) => (
              <button
                key={s.id || 'all'}
                type="button"
                onClick={() => setSkill(s.id)}
                className={cn(
                  'rounded-full border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                  skill === s.id
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                    : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]',
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Pill Tabs */}
        <div
          role="tablist"
          aria-label="Nhóm khóa học"
          className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-default)] pt-3.5"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer',
                tab === t.id
                  ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </Card>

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
      ) : (coursesQuery.data?.length ?? 0) === 0 ? (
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
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {coursesQuery.data!.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              isOwner={isCourseOwner(course, profileQuery.data)}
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
  onToggleFavorite,
  onToggleArchive,
}: {
  course: Course
  isOwner: boolean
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
    <Card interactive className="group flex flex-col justify-between overflow-hidden">
      {/* Flat Editorial Tinted Header (multi-color skill coding, zero AI gradients) */}
      <div>
        <div
          className={cn(
            'relative flex h-28 flex-col justify-between border-b border-[var(--border-default)] p-4',
            visual.surfaceClass,
          )}
        >
          <div className="relative flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-semibold', visual.badgeClass)}>
                {course.category}
              </span>
              <span className="rounded-full bg-[var(--bg-surface)]/85 px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] border border-[var(--border-default)]">
                {formatTemplateLabel(course.template)}
              </span>
            </div>

            {/* Clean Flat Action Buttons (Heart + Archive) */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleFavorite}
                aria-label={course.favorite ? 'Bỏ yêu thích khóa học' : 'Đánh dấu yêu thích khóa học'}
                title={course.favorite ? 'Bỏ yêu thích' : 'Yêu thích'}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-surface)]/90 text-[var(--text-secondary)] border border-[var(--border-default)] hover:text-[var(--brand-primary)] transition-colors cursor-pointer"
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
                  'flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-default)] transition-colors cursor-pointer',
                  course.archived
                    ? 'bg-[var(--text-primary)] text-[var(--bg-surface)]'
                    : 'bg-[var(--bg-surface)]/90 text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <Archive className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="relative flex items-end justify-between">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-xs transition-transform duration-200 group-hover:scale-105"
              style={{ backgroundColor: visual.accentHex }}
            >
              <VisualIcon className="h-5 w-5" strokeWidth={2} />
            </div>
            {isOwner ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-primary)] border border-[var(--border-default)]">
                <Crown className="h-3 w-3" />
                Chủ khóa
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] border border-[var(--border-default)]">
                <Eye className="h-3 w-3" />
                Viewer
              </span>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 pb-4">
          <Link to={`/courses/${course.id}`} className="block">
            <h2
              className="line-clamp-2 text-[16px] font-bold leading-snug text-[var(--text-primary)] group-hover:text-[var(--brand-primary)] transition-colors"
              title={course.title}
            >
              {course.title}
            </h2>
          </Link>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1">
              <VisibilityIcon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              {formatVisibilityLabel(course.visibility)}
            </span>
            <span>·</span>
            <span className="truncate" title={course.owner.fullName}>
              Tác giả:{' '}
              <strong className="font-medium text-[var(--text-primary)]">
                {course.owner.fullName}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* Footer Progress + CTA */}
      <div className="space-y-3.5 px-5 pb-5 pt-1">
        <ProgressBar
          percent={course.progress.percent}
          label={
            <>
              <span className="text-[var(--text-secondary)]">
                {course.progress.done}/{course.progress.total} bài hoàn thành
              </span>
              <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                {formatPercent(course.progress.percent)}
              </span>
            </>
          }
        />

        <Link to={`/courses/${course.id}`} className="block">
          <Button variant="secondary" size="sm" className="w-full justify-center">
            Mở khóa học
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Button>
        </Link>
      </div>
    </Card>
  )
}
