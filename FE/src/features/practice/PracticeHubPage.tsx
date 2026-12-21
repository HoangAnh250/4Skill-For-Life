import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSearch,
  History,
  PlayCircle,
  Sparkles,
} from 'lucide-react'
import { learningService } from '@/api/service'
import { SAMPLE_SUBMITTED_ATTEMPT_ID } from '@/api/mock/mockStore'
import { formatDuration, formatScore } from '@/lib/format'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'

interface PracticeActivityItem {
  courseId: string
  courseTitle: string
  lessonId: string
  lessonTitle: string
  activityId: string
  activityTitle: string
  type: 'ACT14' | 'ACT07'
  estimatedSeconds: number
  runId: string | null
}

async function discoverPracticeActivities(): Promise<PracticeActivityItem[]> {
  const courses = await learningService.listCourses({ tab: 'all' })
  const discovered: PracticeActivityItem[] = []

  for (const course of courses) {
    try {
      const outline = await learningService.getOutline(course.id)
      for (const ch of outline.chapters) {
        for (const ls of ch.lessons) {
          const lesson = await learningService.getLesson(ls.id)
          for (const act of lesson.activities) {
            if (act.type === 'ACT14' || act.type === 'ACT07') {
              discovered.push({
                courseId: course.id,
                courseTitle: course.title,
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
      }
    } catch {
      // Skip courses without outline permission
    }
  }
  return discovered
}

export function PracticeHubPage() {
  const navigate = useNavigate()
  const pushToast = useUiStore((s) => s.pushToast)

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

  const exams = examsQuery.data ?? []
  const attempts = attemptsQuery.data ?? []

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Luyện đề & Chữa đề TOEIC
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Tổng hợp các đề thi (`ACT14`) và bài trắc nghiệm (`ACT07`) từ các khóa học bạn đang có quyền truy cập.
          </p>
        </div>
        <Badge tone="info">API v1 · Tổng hợp theo ngữ cảnh khóa học</Badge>
      </div>

      {/* Available Exams */}
      <section className="space-y-3.5">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-[var(--brand-primary)]" />
          <h2 className="text-lg font-bold text-[var(--text-primary)]">
            Đề luyện tập hiện có ({exams.length})
          </h2>
        </div>

        {exams.length === 0 ? (
          <EmptyState
            title="Chưa có đề thi tương tác nào"
            description="Hãy mở khóa học có hoạt động Quiz (ACT07) hoặc Exam / Mini Test (ACT14) để bắt đầu luyện đề."
            action={
              <Link to="/courses">
                <Button variant="secondary">Về Thư viện khóa học</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {exams.map((item) => (
              <Card key={item.activityId} interactive className="p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="brand">
                      {item.type === 'ACT14' ? 'Mini Test / Exam' : 'Quiz'}
                    </Badge>
                    <Badge tone="neutral">{item.courseTitle}</Badge>
                  </div>
                  <h3 className="text-lg font-bold text-[var(--text-primary)]">
                    {item.activityTitle}
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)]">
                    Bài học: {item.lessonTitle} · Dự kiến {formatDuration(item.estimatedSeconds)} · Chế độ không giới hạn thời gian hoặc theo cấu hình đề.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] pt-4">
                  <Link
                    to={`/lessons/${item.lessonId}`}
                    className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
                  >
                    Mở trong bài học →
                  </Link>
                  <Button
                    disabled={startMutation.isPending}
                    onClick={() => startMutation.mutate(item)}
                  >
                    <PlayCircle className="h-4 w-4" />
                    {startMutation.isPending ? 'Đang khởi tạo...' : 'Làm đề ngay'}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Attempt History */}
      <section className="space-y-3.5">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-[var(--brand-primary)]" />
          <h2 className="text-lg font-bold text-[var(--text-primary)]">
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

