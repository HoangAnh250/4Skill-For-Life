import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  Mic,
  PenTool,
  RotateCcw,
  XCircle,
} from 'lucide-react'
import { learningService } from '@/api/service'
import { SAMPLE_SUBMITTED_ATTEMPT_ID } from '@/api/mock/mockStore'
import { isApiError } from '@/api/types'
import { formatScore } from '@/lib/format'
import { Badge, Button, Card, ProgressRing } from '@/components/ui/Primitives'
import { ErrorState, ForbiddenState, PageSkeleton } from '@/components/feedback/StateViews'
import { cn } from '@/lib/cn'

type ReviewFilter = 'all' | 'wrong' | 'correct'

export function ExamResultPage() {
  const { id: attemptId = '' } = useParams()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<ReviewFilter>('all')

  const resultQuery = useQuery({
    queryKey: ['result', attemptId],
    queryFn: () => learningService.getResult(attemptId),
    enabled: Boolean(attemptId),
    retry: false,
  })

  const retryMutation = useMutation({
    mutationFn: () =>
      learningService.startAttempt(resultQuery.data!.attempt.activityId, {
        runId: resultQuery.data!.attempt.runId,
      }),
    onSuccess: (nextAttempt) => {
      navigate(`/attempts/${nextAttempt.id}`)
    },
  })

  if (resultQuery.isLoading) {
    return <PageSkeleton cards={3} />
  }

  if (resultQuery.isError) {
    if (isApiError(resultQuery.error) && resultQuery.error.status === 403) {
      return <ForbiddenState description={resultQuery.error.message} />
    }
    return (
      <ErrorState
        title="Chưa thể xem kết quả chữa đề"
        message={
          resultQuery.error instanceof Error
            ? resultQuery.error.message
            : 'Dữ liệu chữa bài chỉ nạp sau khi bài thi được nộp.'
        }
        onRetry={() => void resultQuery.refetch()}
      />
    )
  }

  const result = resultQuery.data!
  const { attempt, feedback, scorePercent, submittedAt } = result
  const isSample = attempt.id === SAMPLE_SUBMITTED_ATTEMPT_ID

  const answerMap = new Map(attempt.answers.map((a) => [a.questionId, a]))
  const feedbackMap = new Map(feedback.map((f) => [f.questionId, f]))

  const correctCount = feedback.filter((f) => f.correct === true).length
  const wrongCount = feedback.filter((f) => f.correct === false).length
  const pendingCount = feedback.filter((f) => f.correct === null).length

  const filteredQuestions = attempt.questions.filter((q) => {
    const fb = feedbackMap.get(q.id)
    if (filter === 'wrong') return fb?.correct === false
    if (filter === 'correct') return fb?.correct === true
    return true
  })

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/practice"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay về Luyện đề
        </Link>

        {isSample && (
          <Badge tone="info">Lượt mẫu cố định 50% từ fixtures.json</Badge>
        )}
      </div>

      {/* Result Summary Hero */}
      <Card className="p-6">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-5">
            <ProgressRing
              percent={scorePercent}
              size={84}
              strokeWidth={7}
              label={scorePercent === null ? '—' : `${Math.round(scorePercent)}%`}
            />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={scorePercent === null ? 'info' : scorePercent >= 70 ? 'success' : 'warning'}>
                  {formatScore(scorePercent)}
                </Badge>
                <span className="text-xs text-[var(--text-muted)] font-mono-num">
                  Nộp lúc {new Date(submittedAt).toLocaleString('vi-VN')}
                </span>
              </div>
              <h1 className="text-xl font-bold text-[var(--text-primary)]">
                Kết quả & Chữa đề chi tiết
              </h1>
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="inline-flex items-center gap-1 font-medium text-[var(--status-success)]">
                  <CheckCircle2 className="h-4 w-4" />
                  Đúng: <strong className="font-mono-num">{correctCount}</strong>
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-[var(--status-danger)]">
                  <XCircle className="h-4 w-4" />
                  Sai: <strong className="font-mono-num">{wrongCount}</strong>
                </span>
                {pendingCount > 0 && (
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--status-info)]">
                    <HelpCircle className="h-4 w-4" />
                    Chờ chấm: <strong className="font-mono-num">{pendingCount}</strong>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              disabled={retryMutation.isPending}
              onClick={() => retryMutation.mutate()}
            >
              <RotateCcw className="h-4 w-4" />
              Làm lượt mới
            </Button>
            <Link to="/practice">
              <Button variant="outline">Danh sách đề</Button>
            </Link>
          </div>
        </div>
      </Card>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-[var(--text-primary)]">
          Đối chiếu từng câu hỏi ({filteredQuestions.length})
        </h2>
        <div className="inline-flex rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] p-1">
          {(
            [
              { id: 'all', label: `Tất cả (${attempt.questions.length})` },
              { id: 'wrong', label: `Câu sai (${wrongCount})` },
              { id: 'correct', label: `Câu đúng (${correctCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                filter === tab.id
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Question-by-Question Review */}
      <div className="space-y-4">
        {filteredQuestions.map((q) => {
          const qIdx = attempt.questions.findIndex((x) => x.id === q.id)
          const userAns = answerMap.get(q.id)?.values ?? []
          const fb = feedbackMap.get(q.id)
          const expected = fb?.expected ?? []

          return (
            <Card key={q.id} className="p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="font-mono-num inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-[var(--bg-muted)] px-2 text-xs font-bold text-[var(--text-primary)]">
                    {qIdx + 1}
                  </span>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">{q.prompt}</h3>
                </div>

                {fb?.correct === true ? (
                  <Badge tone="success">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Chính xác
                  </Badge>
                ) : fb?.correct === false ? (
                  <Badge tone="danger">
                    <XCircle className="h-3.5 w-3.5" />
                    Chưa đúng
                  </Badge>
                ) : (
                  <Badge tone="info">
                    <HelpCircle className="h-3.5 w-3.5" />
                    Chưa có điểm
                  </Badge>
                )}
              </div>

              {q.passage && (
                <div className="font-reading rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 text-sm text-[var(--text-secondary)] whitespace-pre-wrap">
                  {q.passage}
                </div>
              )}

              {q.options && q.options.length > 0 ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {q.options.map((opt) => {
                    const isUserPick = userAns.includes(opt.key)
                    const isExpected = expected.includes(opt.key)
                    return (
                      <div
                        key={opt.key}
                        className={cn(
                          'flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm',
                          isExpected
                            ? 'border-[var(--status-success)] bg-[var(--status-success-bg)]/60 text-[var(--text-primary)] font-semibold'
                            : isUserPick && !isExpected
                              ? 'border-[var(--status-danger)] bg-[var(--status-danger-bg)]/60 text-[var(--text-primary)]'
                              : 'border-[var(--border-default)] bg-[var(--bg-canvas)]/40 text-[var(--text-secondary)]',
                        )}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono-num font-bold">{opt.key}.</span>
                          <span>{opt.text}</span>
                        </div>
                        <div className="flex items-center gap-1 text-xs shrink-0">
                          {isExpected && (
                            <span className="inline-flex items-center gap-1 text-[var(--status-success)] font-semibold">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Đáp án đúng
                            </span>
                          )}
                          {isUserPick && !isExpected && (
                            <span className="inline-flex items-center gap-1 text-[var(--status-danger)] font-semibold">
                              <XCircle className="h-3.5 w-3.5" />
                              Bạn chọn
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : q.type === 'speaking' ? (
                <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-sm">
                    <Mic className="h-4 w-4 text-[var(--brand-primary)] shrink-0" />
                    {answerMap.get(q.id)?.assetId ? (
                      <span className="font-medium text-[var(--text-primary)]">
                        Đã nộp bản ghi Speaking{' '}
                        <code className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-xs text-[var(--text-muted)]">
                          {answerMap.get(q.id)?.assetId?.slice(0, 12)}…
                        </code>
                      </span>
                    ) : (
                      <span className="text-[var(--text-muted)]">Chưa đính kèm bản ghi âm cho câu này.</span>
                    )}
                  </div>
                  <Badge tone={answerMap.get(q.id)?.assetId ? 'success' : 'warning'}>
                    {answerMap.get(q.id)?.assetId ? 'Đã lưu file ghi âm' : 'Bỏ trống'}
                  </Badge>
                </div>
              ) : (
                <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--brand-primary)]">
                      <PenTool className="h-3.5 w-3.5" />
                      Bài viết bạn đã nộp
                    </span>
                    {userAns[0] && (
                      <span className="font-mono-num text-[var(--text-muted)]">
                        {userAns[0].trim().split(/\s+/).length} từ
                      </span>
                    )}
                  </div>
                  {userAns[0] ? (
                    <p className="font-reading text-sm leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap">
                      {userAns[0]}
                    </p>
                  ) : (
                    <p className="text-sm italic text-[var(--text-muted)]">
                      Chưa nhập nội dung trả lời cho câu này.
                    </p>
                  )}
                </div>
              )}

              {/* Explanation (only shown when BE provides it) */}
              {fb?.explanation && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--brand-primary-tint)] bg-[var(--brand-primary-soft)] p-4 text-sm text-[var(--text-primary)]">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[var(--brand-primary)]">
                      Giải thích
                    </p>
                    <p className="mt-1">{fb.explanation}</p>
                  </div>
                </div>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}

