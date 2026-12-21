import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSearch,
  History,
  PlayCircle,
  Search,
  Sparkles,
} from 'lucide-react'
import { learningService } from '@/api/service'
import { SAMPLE_SUBMITTED_ATTEMPT_ID } from '@/api/mock/mockStore'
import type { Course } from '@/api/types'
import { formatDuration, formatScore } from '@/lib/format'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

interface PracticeActivityItem {
  courseId: string
  courseTitle: string
  courseTemplate: Course['template']
  chapterTitle: string
  lessonId: string
  lessonTitle: string
  activityId: string
  activityTitle: string
  type: 'ACT14' | 'ACT07'
  estimatedSeconds: number
  runId: string | null
}

type SourceTab = 'all' | 'exam_bank' | 'from_courses'

async function discoverPracticeActivities(): Promise<PracticeActivityItem[]> {
  const courses = await learningService.listCourses({ tab: 'all' })
  const perCourse = await Promise.all(
    courses.map(async (course) => {
      try {
        const outline = await learningService.getOutline(course.id)
        const lessonRefs = outline.chapters.flatMap((ch) =>
          ch.lessons.map((ls) => ({ chapterTitle: ch.title, lessonId: ls.id })),
        )
        const lessons = await Promise.all(
          lessonRefs.map(async (ref) => {
            try {
              const lesson = await learningService.getLesson(ref.lessonId)
              return { chapterTitle: ref.chapterTitle, lesson }
            } catch {
              return null
            }
          }),
        )
        const items: PracticeActivityItem[] = []
        for (const entry of lessons) {
          if (!entry) continue
          const { chapterTitle, lesson } = entry
          for (const act of lesson.activities) {
            if (act.type === 'ACT14' || act.type === 'ACT07') {
              items.push({
                courseId: course.id,
                courseTitle: course.title,
                courseTemplate: course.template,
                chapterTitle,
                lessonId: lesson.id,
                lessonTitle: lesson.title,
                activityId: act.id,
                activityTitle: act.title,
                type: act.type,
                estimatedSeconds: act.estimatedSeconds,
                runId: lesson.runId,
              })
            }
          }
        }
        return items
      } catch {
        return [] as PracticeActivityItem[]
      }
    }),
  )
  return perCourse.flat()
}

export function PracticeHubPage() {
  const navigate = useNavigate()
  const pushToast = useUiStore((s) => s.pushToast)
  const [sourceTab, setSourceTab] = useState<SourceTab>('all')
  const [selectedCourseId, setSelectedCourseId] = useState<string>('all')
  const [search, setSearch] = useState('')

  const examsQuery = useQuery({
    queryKey: ['practice-activities'],
    queryFn: discoverPracticeActivities,
  })

  const attemptsQuery = useQuery({
    queryKey: ['attempts'],
    queryFn: () => learningService.listAttempts(),
  })

  const startMutation = useMutation({
    mutationFn: async (item: PracticeActivityItem) => {
      let runId = item.runId
      if (!runId) {
        const run = await learningService.startRun(item.courseId, {
          kind: 'course',
          targetId: item.courseId,
        })
        runId = run.id
      }
      return learningService.startAttempt(item.activityId, { runId })
    },
    onSuccess: (attempt) => {
      navigate(`/attempts/${attempt.id}`)
    },
    onError: (err) => {
      pushToast({
        tone: 'danger',
        title: 'Không thể bắt đầu lượt làm đề',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    },
  })

  const allExams = examsQuery.data ?? []
  const attempts = attemptsQuery.data ?? []

  const examBankCount = useMemo(
    () => allExams.filter((e) => e.courseTemplate === 'examPreparation').length,
    [allExams],
  )
  const fromCoursesCount = useMemo(
    () => allExams.filter((e) => e.courseTemplate !== 'examPreparation').length,
    [allExams],
  )

  const courseOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of allExams) {
      map.set(item.courseId, item.courseTitle)
    }
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }))
  }, [allExams])

  const filteredExams = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allExams.filter((item) => {
      if (sourceTab === 'exam_bank' && item.courseTemplate !== 'examPreparation') return false
      if (sourceTab === 'from_courses' && item.courseTemplate === 'examPreparation') return false
      if (selectedCourseId !== 'all' && item.courseId !== selectedCourseId) return false
      if (q) {
        const haystack = `${item.activityTitle} ${item.courseTitle} ${item.chapterTitle} ${item.lessonTitle}`.toLowerCase()
        if (!haystack.includes(q)) return false
      }
      return true
    })
  }, [allExams, sourceTab, selectedCourseId, search])

  if (examsQuery.isLoading || attemptsQuery.isLoading) {
    return <PageSkeleton cards={3} />
  }

  if (examsQuery.isError || attemptsQuery.isError) {
    const err = examsQuery.error ?? attemptsQuery.error
    return (
      <ErrorState
        message={err instanceof Error ? err.message : 'Không thể tải danh sách đề luyện tập.'}
        onRetry={() => {
          void examsQuery.refetch()
          void attemptsQuery.refetch()
        }}
      />
    )
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              Luyện đề & Chữa đề TOEIC
            </h1>
            <span className="font-mono-num text-sm font-medium text-[var(--text-muted)]">
              ({allExams.length} đề)
            </span>
          </div>
          <p className="text-sm font-normal text-[var(--text-secondary)]">
            Tập trung đề từ Kho Luyện đề chuyên biệt và các bài kiểm tra trích từ từng khóa học.
          </p>
        </div>
      </div>

      {/* Source Tabs & Filter Controls — crisp 6px / 8px geometry */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-[var(--border-default)] pb-3">
        <div className="inline-flex flex-wrap gap-1">
          {(
            [
              { id: 'all', label: `Tất cả đề (${allExams.length})` },
              { id: 'exam_bank', label: `Kho Luyện đề (${examBankCount})` },
              { id: 'from_courses', label: `Lấy từ khóa học (${fromCoursesCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSourceTab(tab.id)
                setSelectedCourseId('all')
              }}
              className={cn(
                'rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                sourceTab === tab.id
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Tìm tên đề, Part hoặc kỹ năng"
              placeholder="Tìm tên đề, Part, kỹ năng..."
              className="h-9 w-full rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] pl-9 pr-3.5 text-xs text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
            />
          </div>

          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            aria-label="Lọc theo khóa học nguồn"
            className="h-9 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)]"
          >
            <option value="all">Mọi khóa học nguồn</option>
            {courseOptions.map((c) => (
              <option key={c.id} value={c.id}>
                Khóa: {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Available Exams */}
      <section className="space-y-3.5">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-[var(--brand-primary)]" />
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Đề luyện tập hiện có ({filteredExams.length})
          </h2>
        </div>

        {filteredExams.length === 0 ? (
          <EmptyState
            title="Không tìm thấy đề phù hợp bộ lọc"
            description="Thử chuyển sang tab Tất cả đề hoặc xóa từ khóa tìm kiếm."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setSourceTab('all')
                  setSelectedCourseId('all')
                  setSearch('')
                }}
              >
                Hiển thị tất cả đề
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredExams.map((item) => {
              const isFromExamBank = item.courseTemplate === 'examPreparation'
              return (
                <Card key={item.activityId} interactive className="p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={isFromExamBank ? 'brand' : 'info'}>
                        {isFromExamBank ? 'Kho Luyện đề' : `Lấy từ khóa · ${item.courseTitle}`}
                      </Badge>
                      <Badge tone="neutral">
                        {item.type === 'ACT14' ? 'Mini Test / Exam' : 'Quiz bài học'}
                      </Badge>
                    </div>
                    <h3 className="text-[17px] font-semibold leading-snug text-[var(--text-primary)]">
                      {item.activityTitle}
                    </h3>
                    <p className="text-[13px] font-normal text-[var(--text-secondary)]">
                      Nguồn: <span className="font-medium text-[var(--text-primary)]">{item.courseTitle}</span> → {item.chapterTitle} → {item.lessonTitle}
                    </p>
                    <p className="text-[13px] font-normal text-[var(--text-muted)]">
                      Dự kiến {formatDuration(item.estimatedSeconds)} · Tự động lưu nháp và mở chữa đề sau khi nộp.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] pt-3.5">
                    <div className="flex items-center gap-3 text-xs">
                      <Link
                        to={`/courses/${item.courseId}`}
                        className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        Về khóa gốc
                      </Link>
                      <Link
                        to={`/lessons/${item.lessonId}`}
                        className="font-medium text-[var(--text-muted)] hover:text-[var(--brand-primary)]"
                      >
                        Tài liệu bài
                      </Link>
                    </div>
                    <Button
                      size="sm"
                      disabled={startMutation.isPending}
                      onClick={() => startMutation.mutate(item)}
                    >
                      <PlayCircle className="h-3.5 w-3.5" />
                      {startMutation.isPending ? 'Đang khởi tạo...' : 'Làm đề ngay'}
                    </Button>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </section>

      {/* Attempt History */}
      <section className="space-y-3.5">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-[var(--brand-primary)]" />
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Lịch sử lượt làm đề ({attempts.length})
          </h2>
        </div>

        {attempts.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-6 w-6 text-[var(--brand-primary)]" />}
            title="Chưa có lượt làm đề nào"
            description="Khi bạn bắt đầu làm một đề ở phía trên, trạng thái bản nháp và kết quả chấm sẽ lưu tại đây."
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="divide-y divide-[var(--border-default)]">
              {attempts.map((att) => {
                const isSample = att.id === SAMPLE_SUBMITTED_ATTEMPT_ID
                const isActive = att.state === 'active'
                return (
                  <div
                    key={att.id}
                    className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-[var(--bg-muted)]/40 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-[var(--text-primary)] truncate">
                          {att.title}
                        </p>
                        {isActive ? (
                          <Badge tone="warning">
                            <Clock className="h-3 w-3" />
                            Đang làm dở
                          </Badge>
                        ) : (
                          <Badge tone="success">
                            <CheckCircle2 className="h-3 w-3" />
                            Đã nộp
                          </Badge>
                        )}
                        {isSample && (
                          <Badge tone="info">Mẫu minh họa 50%</Badge>
                        )}
                      </div>
                      <p className="text-xs text-[var(--text-muted)] font-mono-num">
                        Bắt đầu: {new Date(att.startedAt).toLocaleString('vi-VN')}
                        {' · '}
                        Điểm: <strong className="text-[var(--text-primary)]">{formatScore(att.scorePercent)}</strong>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {isActive ? (
                        <Link to={`/attempts/${att.id}`}>
                          <Button size="sm">
                            Làm tiếp
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      ) : (
                        <Link to={`/attempts/${att.id}/result`}>
                          <Button size="sm" variant="secondary">
                            <FileSearch className="h-3.5 w-3.5" />
                            Xem chữa đề
                          </Button>
                        </Link>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        )}
      </section>
    </div>
  )
}
