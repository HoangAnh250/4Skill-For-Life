import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudOff,
  FileText,
  Flag,
  RefreshCw,
  Send,
  X,
} from 'lucide-react'
import { learningService } from '@/api/service'
import { isApiError, type Answer, type Question } from '@/api/types'
import { formatClock } from '@/lib/format'
import { DevMockToolbar } from '@/components/dev/DevMockToolbar'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  PageSkeleton,
  ToastViewport,
} from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

export function ExamAttemptPage() {
  const { id: attemptId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const [answersMap, setAnswersMap] = useState<Record<string, string[]>>({})
  const [flagged, setFlagged] = useState<Record<string, boolean>>({})
  const [activeIndex, setActiveIndex] = useState(0)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null)

  const initializedRef = useRef(false)

  const attemptQuery = useQuery({
    queryKey: ['attempt', attemptId],
    queryFn: () => learningService.getAttempt(attemptId),
    enabled: Boolean(attemptId),
    retry: false,
  })

  // Hydrate draft answers once on load
  useEffect(() => {
    const attempt = attemptQuery.data
    if (!attempt || initializedRef.current) return
    initializedRef.current = true
    const nextMap: Record<string, string[]> = {}
    for (const a of attempt.answers) {
      nextMap[a.questionId] = a.values
    }
    setAnswersMap(nextMap)

    if (attempt.state === 'submitted') {
      navigate(`/attempts/${attempt.id}/result`, { replace: true })
    }
  }, [attemptQuery.data, navigate])

  // Countdown if deadline is present
  useEffect(() => {
    const deadline = attemptQuery.data?.deadline
    if (!deadline) {
      setRemainingSeconds(null)
      return
    }
    const update = () => {
      const diff = Math.max(0, Math.floor((new Date(deadline).getTime() - Date.now()) / 1000))
      setRemainingSeconds(diff)
    }
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [attemptQuery.data?.deadline])

  const buildAnswerPayload = (map: Record<string, string[]>): Answer[] =>
    Object.entries(map)
      .filter(([, values]) => values.length > 0)
      .map(([questionId, values]) => ({ questionId, values }))

  const saveMutation = useMutation({
    mutationFn: (map: Record<string, string[]>) =>
      learningService.saveAnswers(attemptId, { answers: buildAnswerPayload(map) }),
    onSuccess: () => {
      setSaveError(null)
      setLastSavedAt(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
    },
    onError: (err) => {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Mất kết nối khi lưu bản nháp. Đáp án vẫn được giữ trên máy.',
      )
    },
  })

  const submitMutation = useMutation({
    mutationFn: () =>
      learningService.submitAttempt(attemptId, {
        answers: buildAnswerPayload(answersMap),
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(['result', attemptId], result)
      void queryClient.invalidateQueries({ queryKey: ['attempts'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setConfirmOpen(false)
      pushToast({ tone: 'success', title: 'Đã nộp bài thành công!' })
      navigate(`/attempts/${attemptId}/result`, { replace: true })
    },
    onError: (err) => {
      pushToast({
        tone: 'danger',
        title: 'Nộp bài thất bại',
        description:
          err instanceof Error
            ? err.message
            : 'Mất mạng khi nộp bài. Bạn có thể bấm nộp lại mà không mất đáp án.',
      })
    },
  })

  const questions: Question[] = attemptQuery.data?.questions ?? []
  const currentQuestion = questions[activeIndex]

  // Questions belonging to same stimulus group (e.g. Part 7 Notice shared passage)
  const sameGroupIndices = useMemo(() => {
    if (!currentQuestion?.group) return [activeIndex]
    return questions
      .map((q, idx) => (q.group === currentQuestion.group ? idx : -1))
      .filter((idx) => idx >= 0)
  }, [questions, currentQuestion, activeIndex])

  const answeredCount = questions.filter((q) => (answersMap[q.id]?.length ?? 0) > 0).length
  const unansweredCount = Math.max(0, questions.length - answeredCount)

  const handleSelectOption = (question: Question, optionKey: string) => {
    setAnswersMap((prev) => {
      const existing = prev[question.id] ?? []
      let nextValues: string[]
      if (question.type === 'multiple') {
        nextValues = existing.includes(optionKey)
          ? existing.filter((k) => k !== optionKey)
          : [...existing, optionKey]
      } else {
        nextValues = [optionKey]
      }
      const nextMap = { ...prev, [question.id]: nextValues }
      saveMutation.mutate(nextMap)
      return nextMap
    })
  }

  const handleTextAnswer = (questionId: string, value: string) => {
    setAnswersMap((prev) => {
      const nextMap = { ...prev, [questionId]: value.trim() ? [value] : [] }
      return nextMap
    })
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Focus Topbar */}
      <header className="sticky top-0 z-30 flex h-15 items-center justify-between gap-3 border-b border-[var(--border-default)] bg-[var(--bg-surface)]/95 px-4 backdrop-blur-md lg:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/practice"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            aria-label="Quay lại danh sách luyện đề"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold text-[var(--text-primary)]">
              Phòng làm đề · {currentQuestion?.part ? `TOEIC Part ${currentQuestion.part}` : 'Luyện tập'}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Đã trả lời <strong className="font-mono-num text-[var(--text-primary)]">{answeredCount}/{questions.length}</strong> câu
              {lastSavedAt && !saveError && ` · Lưu nháp lúc ${lastSavedAt}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Deadline / Untimed badge */}
          <Badge tone={remainingSeconds !== null && remainingSeconds < 120 ? 'danger' : 'neutral'} className="font-mono-num">
            <Clock className="h-3.5 w-3.5" />
            {remainingSeconds === null ? 'Không giới hạn thời gian' : formatClock(remainingSeconds)}
          </Badge>

          <DevMockToolbar />

          <Button
            disabled={submitMutation.isPending || questions.length === 0}
            onClick={() => setConfirmOpen(true)}
          >
            <Send className="h-3.5 w-3.5" />
            Nộp bài
          </Button>
        </div>
      </header>

      {/* Network Draft Save Error Banner (keeps user's answers!) */}
      {saveError && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--status-danger-bg)] px-6 py-2.5 text-xs text-[var(--status-danger)]">
          <span className="inline-flex items-center gap-2 font-medium">
            <CloudOff className="h-4 w-4 shrink-0" />
            {saveError} (Các đáp án bạn chọn vẫn được giữ nguyên trên trình duyệt.)
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate(answersMap)}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', saveMutation.isPending && 'animate-spin')} />
            Thử lưu lại
          </Button>
        </div>
      )}

      {/* Main Body */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">
        {attemptQuery.isLoading ? (
          <PageSkeleton cards={2} />
        ) : attemptQuery.isError ? (
          isApiError(attemptQuery.error) && attemptQuery.error.status === 403 ? (
            <ForbiddenState
              description={attemptQuery.error.message}
              action={
                <Link to="/practice">
                  <Button variant="outline">Quay về Luyện đề</Button>
                </Link>
              }
            />
          ) : (
            <ErrorState
              message={
                attemptQuery.error instanceof Error
                  ? attemptQuery.error.message
                  : 'Không thể tải lượt làm bài.'
              }
              onRetry={() => void attemptQuery.refetch()}
            />
          )
        ) : questions.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6 text-[var(--brand-primary)]" />}
            title="Đề này chưa có câu hỏi có cấu trúc"
            description="Theo quy ước hệ thống, với đề PDF chưa tách câu hỏi có cấu trúc, hãy mở trực tiếp trình đọc PDF trong bài học."
            action={
              <Link to="/courses">
                <Button variant="secondary">Mở lại trong khóa học</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_280px]">
            {/* LEFT PANE: Shared Passage / Stimulus */}
            <Card className="p-6 flex flex-col gap-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-7rem)] overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] pb-3">
                <div className="flex items-center gap-2">
                  <Badge tone="brand">
                    {currentQuestion.part ? `Part ${currentQuestion.part}` : 'Ngữ liệu đề bài'}
                  </Badge>
                  {currentQuestion.group && sameGroupIndices.length > 1 && (
                    <Badge tone="info">
                      Đoạn văn chung cho câu {sameGroupIndices.map((i) => i + 1).join(' – ')}
                    </Badge>
                  )}
                </div>
                {currentQuestion.tags.length > 0 && (
                  <span className="text-xs text-[var(--text-muted)]">
                    #{currentQuestion.tags.join(' #')}
                  </span>
                )}
              </div>

              {currentQuestion.passage ? (
                <div className="font-reading rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-5 text-[16px] leading-[1.78] text-[var(--text-primary)] whitespace-pre-wrap">
                  {currentQuestion.passage}
                </div>
              ) : (
                <p className="text-sm text-[var(--text-muted)]">
                  Câu hỏi độc lập không kèm đoạn văn chung. Đọc yêu cầu ở khung câu hỏi bên cạnh.
                </p>
              )}
            </Card>

            {/* CENTER PANE: Active Question (or Group Questions) */}
            <div className="space-y-4">
              {sameGroupIndices.map((qIdx) => {
                const q = questions[qIdx]
                const chosen = answersMap[q.id] ?? []
                const isSelected = qIdx === activeIndex
                const isFlagged = Boolean(flagged[q.id])

                return (
                  <Card
                    key={q.id}
                    onClick={() => setActiveIndex(qIdx)}
                    className={cn(
                      'p-6 space-y-4 transition-all',
                      isSelected && 'ring-2 ring-[var(--brand-primary)] border-transparent',
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-num inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-[var(--brand-primary)] px-2 text-xs font-bold text-white">
                          {qIdx + 1}
                        </span>
                        <h2 className="text-base font-bold text-[var(--text-primary)]">
                          {q.prompt}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setFlagged((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                        }}
                        aria-label="Đánh dấu xem lại câu này"
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer shrink-0',
                          isFlagged
                            ? 'border-[var(--status-warning)] bg-[var(--status-warning-bg)] text-[var(--status-warning)]'
                            : 'border-[var(--border-default)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        <Flag className="h-3 w-3" />
                        {isFlagged ? 'Đã đánh dấu' : 'Xem lại'}
                      </button>
                    </div>

                    {q.options && q.options.length > 0 ? (
                      <div className="space-y-2.5" role="radiogroup" aria-label={`Phương án câu ${qIdx + 1}`}>
                        {q.options.map((opt) => {
                          const checked = chosen.includes(opt.key)
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              role={q.type === 'multiple' ? 'checkbox' : 'radio'}
                              aria-checked={checked}
                              onClick={() => handleSelectOption(q, opt.key)}
                              className={cn(
                                'flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition-all cursor-pointer',
                                checked
                                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] font-semibold text-[var(--text-primary)]'
                                  : 'border-[var(--border-default)] bg-[var(--bg-canvas)]/60 text-[var(--text-primary)] hover:border-[var(--brand-primary-tint)] hover:bg-[var(--bg-surface)]',
                              )}
                            >
                              <span
                                className={cn(
                                  'font-mono-num flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold',
                                  checked
                                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
                                )}
                              >
                                {opt.key}
                              </span>
                              <span className="flex-1">{opt.text}</span>
                            </button>
                          )
                        })}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <textarea
                          rows={4}
                          value={chosen[0] ?? ''}
                          onChange={(e) => handleTextAnswer(q.id, e.target.value)}
                          onBlur={() => saveMutation.mutate(answersMap)}
                          placeholder="Nhập câu trả lời của bạn..."
                          className="w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
                        />
                      </div>
                    )}
                  </Card>
                )
              })}

              <div className="flex items-center justify-between pt-2">
                <Button
                  variant="outline"
                  disabled={activeIndex <= 0}
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Câu trước
                </Button>
                <Button
                  variant="secondary"
                  disabled={activeIndex >= questions.length - 1}
                  onClick={() => setActiveIndex((i) => Math.min(questions.length - 1, i + 1))}
                >
                  Câu tiếp
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* RIGHT PANE: Study4-inspired Question Palette */}
            <aside>
              <Card className="p-5 space-y-4 lg:sticky lg:top-20">
                <div>
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    Bảng chuyển câu
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Bấm số câu để nhảy nhanh
                  </p>
                </div>

                <div className="grid grid-cols-5 gap-2">
                  {questions.map((q, idx) => {
                    const isAnswered = (answersMap[q.id]?.length ?? 0) > 0
                    const isCurrent = idx === activeIndex
                    const isFlagged = Boolean(flagged[q.id])
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        aria-label={`Câu ${idx + 1}${isAnswered ? ', đã trả lời' : ', chưa trả lời'}${isFlagged ? ', đã đánh dấu' : ''}`}
                        className={cn(
                          'relative font-mono-num flex h-10 items-center justify-center rounded-xl border text-xs font-bold transition-all cursor-pointer',
                          isCurrent
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white shadow-sm'
                            : isAnswered
                              ? 'border-[var(--status-success)]/40 bg-[var(--status-success-bg)] text-[var(--status-success)]'
                              : 'border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)]',
                        )}
                      >
                        {idx + 1}
                        {isFlagged && (
                          <span
                            aria-hidden="true"
                            className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-[var(--status-warning)] ring-2 ring-[var(--bg-surface)]"
                          />
                        )}
                      </button>
                    )
                  })}
                </div>

                {/* Legend (color + shape/text) */}
                <div className="space-y-1.5 border-t border-[var(--border-default)] pt-3 text-xs text-[var(--text-secondary)]">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 rounded bg-[var(--brand-primary)]" />
                      Đang chọn
                    </span>
                    <span className="font-mono-num">Câu {activeIndex + 1}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-success)]" />
                      Đã trả lời
                    </span>
                    <span className="font-mono-num font-semibold">{answeredCount}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)]" />
                      Chưa trả lời
                    </span>
                    <span className="font-mono-num font-semibold">{unansweredCount}</span>
                  </div>
                </div>

                <Button
                  className="w-full justify-center"
                  disabled={submitMutation.isPending}
                  onClick={() => setConfirmOpen(true)}
                >
                  <Send className="h-3.5 w-3.5" />
                  Nộp bài ({answeredCount}/{questions.length})
                </Button>
              </Card>
            </aside>
          </div>
        )}
      </main>

      {/* Submit Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => !submitMutation.isPending && setConfirmOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Xác nhận nộp bài"
            className="relative z-10 w-full max-w-md rounded-[26px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--status-warning-bg)] text-[var(--status-warning)]">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    Xác nhận nộp bài?
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Sau khi nộp, đáp án sẽ được chốt và mở phần chữa đề.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submitMutation.isPending}
                onClick={() => setConfirmOpen(false)}
                aria-label="Đóng"
                className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-[var(--bg-canvas)] p-4 text-sm space-y-1">
              <p>
                Số câu đã trả lời: <strong className="font-mono-num text-[var(--status-success)]">{answeredCount}</strong> / {questions.length}
              </p>
              <p>
                Số câu còn trống:{' '}
                <strong
                  className={cn(
                    'font-mono-num',
                    unansweredCount > 0 ? 'text-[var(--status-warning)]' : 'text-[var(--text-primary)]',
                  )}
                >
                  {unansweredCount}
                </strong>
              </p>
              {unansweredCount > 0 && (
                <p className="pt-1 text-xs text-[var(--status-warning)]">
                  Bạn vẫn còn câu chưa chọn đáp án. Có thể quay lại kiểm tra hoặc nộp ngay.
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                disabled={submitMutation.isPending}
                onClick={() => setConfirmOpen(false)}
              >
                Kiểm tra lại
              </Button>
              <Button
                disabled={submitMutation.isPending}
                onClick={() => submitMutation.mutate()}
              >
                {submitMutation.isPending ? 'Đang gửi bài...' : 'Chốt & Nộp bài'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <ToastViewport />
    </div>
  )
}

