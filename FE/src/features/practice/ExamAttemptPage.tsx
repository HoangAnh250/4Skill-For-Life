import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudOff,
  FileText,
  Flag,
  Headphones,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  Mic,
  Pause,
  PenTool,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  X,
} from 'lucide-react'
import { API_MODE, learningService } from '@/api/service'
import { isApiError, type Answer, type Question, type Resource } from '@/api/types'
import { formatClock } from '@/lib/format'
import { DevMockToolbar } from '@/components/dev/DevMockToolbar'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { ExamSpeakingRecorder, ExamWritingEditor } from './ExamSkillQuestionCard'
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  PageSkeleton,
  ToastViewport,
} from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { useMediaStore } from '@/stores/useMediaStore'
import { cn } from '@/lib/cn'

interface PartMeta {
  title: string
  skill: 'listening' | 'reading'
  hint: string
}

const TOEIC_PART_META: Record<number, PartMeta> = {
  1: {
    title: 'Part 1 · Photographs',
    skill: 'listening',
    hint: '1 ảnh + 1 audio → 1 câu (4 lựa chọn A–D, thi thật chỉ nghe không in chữ đáp án)',
  },
  2: {
    title: 'Part 2 · Question–Response',
    skill: 'listening',
    hint: 'Chỉ nghe audio → 1 câu (chỉ có 3 lựa chọn A, B, C — không có D)',
  },
  3: {
    title: 'Part 3 · Conversations',
    skill: 'listening',
    hint: '1 đoạn hội thoại (+ bảng/hình nếu có) → 3 câu hỏi chung nhóm',
  },
  4: {
    title: 'Part 4 · Talks',
    skill: 'listening',
    hint: '1 bài nói ngắn (+ bảng/hình nếu có) → 3 câu hỏi chung nhóm',
  },
  5: {
    title: 'Part 5 · Incomplete Sentences',
    skill: 'reading',
    hint: 'Câu đơn độc lập — điền từ/ngữ pháp (không có đoạn văn chung)',
  },
  6: {
    title: 'Part 6 · Text Completion',
    skill: 'reading',
    hint: '1 đoạn văn có 4 chỗ trống → 4 câu hỏi chung nhóm',
  },
  7: {
    title: 'Part 7 · Reading Comprehension',
    skill: 'reading',
    hint: 'Đoạn đơn (2–4 câu) hoặc đoạn đôi/ba liên kết (5 câu)',
  },
}

interface SectionInfo {
  key: string
  label: string
  title: string
  skill: 'listening' | 'reading' | 'speaking' | 'writing'
  hint: string
  order: number
}

function getQuestionSection(q: Question): SectionInfo {
  if (q.part && TOEIC_PART_META[q.part]) {
    const meta = TOEIC_PART_META[q.part]
    return {
      key: `part-${q.part}`,
      label: `Part ${q.part}`,
      title: meta.title,
      skill: meta.skill,
      hint: meta.hint,
      order: q.part,
    }
  }
  if (q.type === 'speaking') {
    return {
      key: 'speaking',
      label: 'Speaking',
      title: 'TOEIC Speaking · Ghi âm chuẩn ETS',
      skill: 'speaking',
      hint: 'Chuẩn bị theo đồng hồ ETS → Ghi âm và lưu bản ghi cho từng câu hỏi',
      order: 101,
    }
  }
  if (q.type === 'writing') {
    return {
      key: 'writing',
      label: 'Writing',
      title: 'TOEIC Writing · Soạn thảo chuẩn ETS',
      skill: 'writing',
      hint: 'Viết câu theo tranh, trả lời email hoặc bài luận nêu quan điểm (tự động đếm từ)',
      order: 102,
    }
  }
  return {
    key: 'general',
    label: 'Tổng hợp',
    title: 'Phòng làm đề TOEIC',
    skill: 'reading',
    hint: 'Trả lời đầy đủ các câu hỏi rồi bấm Nộp bài để xem kết quả',
    order: 103,
  }
}

export function ExamAttemptPage() {
  const { id: attemptId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const [answersMap, setAnswersMap] = useState<Record<string, string[]>>({})
  const [assetIdsMap, setAssetIdsMap] = useState<Record<string, string>>({})
  const [flagged, setFlagged] = useState<Record<string, boolean>>({})
  const [activeIndex, setActiveIndex] = useState(0)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null)
  const [examStrictAudio, setExamStrictAudio] = useState(false)
  const [playedOnceIds, setPlayedOnceIds] = useState<Record<string, boolean>>({})
  const [activePassageTab, setActivePassageTab] = useState(0)

  const initializedRef = useRef(false)

  const attemptQuery = useQuery({
    queryKey: ['attempt', attemptId],
    queryFn: () => learningService.getAttempt(attemptId),
    enabled: Boolean(attemptId),
    retry: false,
  })

  useEffect(() => {
    const attempt = attemptQuery.data
    if (!attempt || initializedRef.current) return
    initializedRef.current = true
    const nextMap: Record<string, string[]> = {}
    const nextAssets: Record<string, string> = {}
    for (const a of attempt.answers) {
      if (a.values.length > 0) nextMap[a.questionId] = a.values
      if (a.assetId) nextAssets[a.questionId] = a.assetId
    }
    setAnswersMap(nextMap)
    setAssetIdsMap(nextAssets)

    if (attempt.state === 'submitted') {
      navigate(`/attempts/${attempt.id}/result`, { replace: true })
    }
  }, [attemptQuery.data, navigate])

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

  // Reset multi-passage tab when group changes
  const questions: Question[] = attemptQuery.data?.questions ?? []
  const currentQuestion = questions[activeIndex]
  useEffect(() => {
    setActivePassageTab(0)
  }, [currentQuestion?.group, currentQuestion?.id])

  const buildAnswerPayload = (
    valuesMap: Record<string, string[]>,
    assetsMap: Record<string, string>,
  ): Answer[] => {
    const ids = new Set([...Object.keys(valuesMap), ...Object.keys(assetsMap)])
    const payload: Answer[] = []
    for (const questionId of ids) {
      const values = valuesMap[questionId] ?? []
      const assetId = assetsMap[questionId]
      if (values.length > 0 || assetId) {
        payload.push(assetId ? { questionId, values, assetId } : { questionId, values })
      }
    }
    return payload
  }

  const saveMutation = useMutation({
    mutationFn: (payload: { values: Record<string, string[]>; assets: Record<string, string> }) =>
      learningService.saveAnswers(attemptId, {
        answers: buildAnswerPayload(payload.values, payload.assets),
      }),
    onSuccess: () => {
      setSaveError(null)
      setLastSavedAt(
        new Date().toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      )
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
        answers: buildAnswerPayload(answersMap, assetIdsMap),
      }),
    onSuccess: (result) => {
      useMediaStore.getState().stopAll()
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

  // Distinct sections (Part 1–7 or Speaking / Writing) present in this attempt
  const partSummaries = useMemo(() => {
    const map = new Map<
      string,
      { section: SectionInfo; firstIdx: number; total: number; answered: number }
    >()
    questions.forEach((q, idx) => {
      const sec = getQuestionSection(q)
      const existing = map.get(sec.key)
      const isAns = (answersMap[q.id]?.length ?? 0) > 0 || Boolean(assetIdsMap[q.id])
      if (!existing) {
        map.set(sec.key, { section: sec, firstIdx: idx, total: 1, answered: isAns ? 1 : 0 })
      } else {
        existing.total += 1
        if (isAns) existing.answered += 1
      }
    })
    return Array.from(map.values()).sort((a, b) => a.section.order - b.section.order)
  }, [questions, answersMap, assetIdsMap])

  // Grouped questions sharing the same `group` (Part 3/4: 3 questions, Part 6: 4 questions, Part 7: 2-5 questions)
  const sameGroupIndices = useMemo(() => {
    if (!currentQuestion?.group) return [activeIndex]
    return questions
      .map((q, idx) => (q.group === currentQuestion.group ? idx : -1))
      .filter((idx) => idx >= 0)
  }, [questions, currentQuestion, activeIndex])

  // Determine whether this question needs a left Stimulus Pane (false for Part 2 & Part 5 standalone!)
  const stimulusAudio = currentQuestion?.resources.filter((r) => r.kind === 'audio') ?? []
  const stimulusImages = currentQuestion?.resources.filter((r) => r.kind === 'image') ?? []
  const passageBlocks = useMemo(() => {
    // C04: Prefer explicit passages[] from v1.1; fallback to --- delimiter in passage
    if (currentQuestion?.passages && currentQuestion.passages.length > 0) {
      return currentQuestion.passages.map((b) => b.trim()).filter(Boolean)
    }
    if (!currentQuestion?.passage) return []
    return currentQuestion.passage
      .split(/\n---\n/)
      .map((block) => block.trim())
      .filter(Boolean)
  }, [currentQuestion?.passages, currentQuestion?.passage])

  const currentSection = currentQuestion ? getQuestionSection(currentQuestion) : undefined
  const isPart2 = currentQuestion?.part === 2
  const isPart5 = currentQuestion?.part === 5
  const hasLeftStimulus =
    !isPart2 &&
    !isPart5 &&
    (passageBlocks.length > 0 || stimulusImages.length > 0 || stimulusAudio.length > 0)

  const answeredCount = questions.filter(
    (q) => (answersMap[q.id]?.length ?? 0) > 0 || Boolean(assetIdsMap[q.id]),
  ).length
  const unansweredCount = Math.max(0, questions.length - answeredCount)

  const handleSelectOption = (question: Question, optionKey: string) => {
    setAnswersMap((prev) => {
      const existing = prev[question.id] ?? []
      const nextValues =
        question.type === 'multiple'
          ? existing.includes(optionKey)
            ? existing.filter((k) => k !== optionKey)
            : [...existing, optionKey]
          : [optionKey]
      const nextMap = { ...prev, [question.id]: nextValues }
      saveMutation.mutate({ values: nextMap, assets: assetIdsMap })
      return nextMap
    })
  }

  const jumpGroup = (dir: -1 | 1) => {
    if (dir === -1) {
      const prevIdx = Math.max(0, sameGroupIndices[0] - 1)
      setActiveIndex(prevIdx)
    } else {
      const nextIdx = Math.min(questions.length - 1, sameGroupIndices[sameGroupIndices.length - 1] + 1)
      setActiveIndex(nextIdx)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Focus Topbar — min-h instead of fixed h so narrow 390px screens never clip title */}
      <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-2 border-b border-[var(--border-default)] bg-[var(--bg-surface)]/95 px-3 py-2 backdrop-blur-md sm:gap-3 sm:px-4 lg:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
          <Link
            to="/practice"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            aria-label="Quay lại danh sách luyện đề"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-bold leading-snug text-[var(--text-primary)]">
              {currentSection ? currentSection.title : 'Phòng làm đề TOEIC'}
            </h1>
            <p className="truncate text-xs leading-snug text-[var(--text-muted)]">
              <span className="hidden sm:inline">Đã trả lời </span>
              <strong className="font-mono-num text-[var(--text-primary)]">
                {answeredCount}/{questions.length}
              </strong>
              <span className="hidden sm:inline"> câu</span>
              {lastSavedAt && !saveError && (
                <>
                  <span className="hidden sm:inline"> · Lưu nháp lúc {lastSavedAt}</span>
                  <span className="sm:hidden"> · Đã lưu</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge
            tone={remainingSeconds !== null && remainingSeconds < 120 ? 'danger' : 'neutral'}
            className="font-mono-num"
          >
            <Clock className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {remainingSeconds === null ? 'Không giới hạn thời gian' : formatClock(remainingSeconds)}
            </span>
            <span className="sm:hidden">
              {remainingSeconds === null ? '∞' : formatClock(remainingSeconds)}
            </span>
          </Badge>

          <div className="hidden sm:block">
            <DevMockToolbar />
          </div>

          <Button
            size="sm"
            disabled={submitMutation.isPending || questions.length === 0}
            onClick={() => setConfirmOpen(true)}
          >
            <Send className="h-3.5 w-3.5" />
            Nộp bài
          </Button>
        </div>
      </header>

      {/* Study4 / ETS Part Switcher Bar */}
      {partSummaries.length > 0 && currentQuestion && (
        <div className="border-b border-[var(--border-default)] bg-[var(--bg-surface)]/75 px-4 py-2.5 lg:px-6">
          <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Chuyển nhanh theo phần thi TOEIC">
              {partSummaries.map((ps) => {
                const active = currentSection?.key === ps.section.key
                return (
                  <button
                    key={ps.section.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveIndex(ps.firstIdx)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all cursor-pointer',
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white shadow-xs'
                        : 'border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {ps.section.skill === 'listening' ? (
                      <Headphones className="h-3 w-3" />
                    ) : ps.section.skill === 'speaking' ? (
                      <Mic className="h-3 w-3" />
                    ) : ps.section.skill === 'writing' ? (
                      <PenTool className="h-3 w-3" />
                    ) : (
                      <BookOpen className="h-3 w-3" />
                    )}
                    <span>{ps.section.label}</span>
                    <span className={cn('font-mono-num text-[10px]', active ? 'text-white/85' : 'text-[var(--text-muted)]')}>
                      ({ps.answered}/{ps.total})
                    </span>
                  </button>
                )
              })}
            </div>

            {currentSection && (
              <p className="hidden xl:block text-xs text-[var(--text-muted)]">
                {currentSection.hint}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Save Error Banner */}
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
            onClick={() => saveMutation.mutate({ values: answersMap, assets: assetIdsMap })}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', saveMutation.isPending && 'animate-spin')} />
            Thử lưu lại
          </Button>
        </div>
      )}

      {/* Main Exam Body — Adaptive 2-col (Part 2 / Part 5) vs 3-col (Part 1, 3, 4, 6, 7) */}
      <main className="mx-auto w-full max-w-[1520px] flex-1 p-4 pb-24 lg:p-6">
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
            description="Với đề PDF chưa tách câu hỏi có cấu trúc, hãy mở trực tiếp trình đọc PDF trong bài học."
            action={
              <Link to="/courses">
                <Button variant="secondary">Mở lại trong khóa học</Button>
              </Link>
            }
          />
        ) : (
          <div
            className={cn(
              'grid grid-cols-1 gap-6 items-start',
              hasLeftStimulus
                ? 'lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_280px]'
                : 'lg:grid-cols-[minmax(0,1fr)_300px]',
            )}
          >
            {/* LEFT STIMULUS PANE (Only shown for Part 1, 3, 4, 6, 7 — auto-sized height, never empty void!) */}
            {hasLeftStimulus && (
              <Card className="p-6 flex flex-col gap-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-8rem)] overflow-y-auto">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={currentSection?.skill === 'listening' || currentSection?.skill === 'speaking' ? 'secondary' : 'brand'}>
                      {currentSection?.skill === 'listening' ? (
                        <>
                          <Headphones className="h-3 w-3" /> Đoạn nghe · {currentSection.label}
                        </>
                      ) : currentSection?.skill === 'speaking' ? (
                        <>
                          <Mic className="h-3 w-3" /> Đề bài Speaking
                        </>
                      ) : currentSection?.skill === 'writing' ? (
                        <>
                          <PenTool className="h-3 w-3" /> Đề bài Writing
                        </>
                      ) : (
                        <>
                          <BookOpen className="h-3 w-3" /> Bài đọc · {currentSection?.label ?? 'TOEIC'}
                        </>
                      )}
                    </Badge>
                    {sameGroupIndices.length > 1 && (
                      <Badge tone="info">
                        Chung cho câu {sameGroupIndices[0] + 1} –{' '}
                        {sameGroupIndices[sameGroupIndices.length - 1] + 1} ({sameGroupIndices.length} câu)
                      </Badge>
                    )}
                  </div>

                  {stimulusAudio.length > 0 && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={examStrictAudio}
                        onChange={(e) => setExamStrictAudio(e.target.checked)}
                        className="accent-[var(--brand-primary)]"
                      />
                      Thi thật (nghe 1 lần)
                    </label>
                  )}
                </div>

                {/* Listening Audio Player(s) */}
                {stimulusAudio.map((res, idx) => (
                  <ExamAudioStimulus
                    key={res.assetId ?? idx}
                    resource={res}
                    strictOnce={examStrictAudio}
                    alreadyPlayed={Boolean(playedOnceIds[res.assetId ?? `${currentQuestion.id}-${idx}`])}
                    onFinishedOnce={() =>
                      setPlayedOnceIds((prev) => ({
                        ...prev,
                        [res.assetId ?? `${currentQuestion.id}-${idx}`]: true,
                      }))
                    }
                  />
                ))}

                {/* Photograph / Graphic Stimulus (Real image in HTTP mode, placeholder in Mock mode) */}
                {stimulusImages.map((img, idx) => (
                  <ExamImageStimulus
                    key={img.assetId ?? idx}
                    resource={img}
                    part={currentQuestion.part}
                  />
                ))}

                {/* Reading Passage(s) — supports Single, Double, Triple Passages separated by --- */}
                {passageBlocks.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {passageBlocks.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActivePassageTab(idx)}
                        className={cn(
                          'rounded-full px-3 py-1 text-xs font-semibold cursor-pointer transition-colors',
                          activePassageTab === idx
                            ? 'bg-[var(--brand-primary)] text-white'
                            : 'bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                        )}
                      >
                        Văn bản {idx + 1} / {passageBlocks.length}
                      </button>
                    ))}
                  </div>
                )}

                {passageBlocks.length > 0 && (
                  <div className="font-reading rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-5 text-[15.5px] leading-[1.78] text-[var(--text-primary)] whitespace-pre-wrap">
                    {passageBlocks[Math.min(activePassageTab, passageBlocks.length - 1)]}
                  </div>
                )}
              </Card>
            )}

            {/* CENTER QUESTION(S) COLUMN */}
            <div className="space-y-4">
              {/* Part 2 inline audio banner right above the 3-option card */}
              {isPart2 && stimulusAudio.length > 0 && (
                <Card className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge tone="secondary">
                      <Headphones className="h-3 w-3" /> Part 2 · Hỏi–Đáp (chỉ 3 phương án A–B–C)
                    </Badge>
                    <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={examStrictAudio}
                        onChange={(e) => setExamStrictAudio(e.target.checked)}
                        className="accent-[var(--brand-primary)]"
                      />
                      Thi thật (nghe 1 lần)
                    </label>
                  </div>
                  <ExamAudioStimulus
                    resource={stimulusAudio[0]}
                    strictOnce={examStrictAudio}
                    alreadyPlayed={Boolean(playedOnceIds[stimulusAudio[0].assetId ?? currentQuestion.id])}
                    onFinishedOnce={() =>
                      setPlayedOnceIds((prev) => ({
                        ...prev,
                        [stimulusAudio[0].assetId ?? currentQuestion.id]: true,
                      }))
                    }
                  />
                </Card>
              )}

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
                      <div className="flex items-start gap-2.5">
                        <span className="font-mono-num mt-0.5 inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-[var(--brand-primary)] px-2 text-xs font-bold text-white">
                          {qIdx + 1}
                        </span>
                        <h2 className="text-base font-bold leading-snug text-[var(--text-primary)]">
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
                      <div
                        className="space-y-2.5"
                        role="radiogroup"
                        aria-label={`Phương án câu ${qIdx + 1}`}
                      >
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
                    ) : q.type === 'speaking' ? (
                      <ExamSpeakingRecorder
                        question={q}
                        savedAssetId={assetIdsMap[q.id]}
                        onUploadedAsset={(assetId) => {
                          const nextAssets = { ...assetIdsMap, [q.id]: assetId }
                          setAssetIdsMap(nextAssets)
                          saveMutation.mutate({ values: answersMap, assets: nextAssets })
                        }}
                      />
                    ) : q.type === 'writing' ? (
                      <ExamWritingEditor
                        question={q}
                        value={chosen[0] ?? ''}
                        onChange={(val) =>
                          setAnswersMap((prev) => ({
                            ...prev,
                            [q.id]: val.trim() ? [val] : [],
                          }))
                        }
                        onBlurSave={() =>
                          saveMutation.mutate({ values: answersMap, assets: assetIdsMap })
                        }
                      />
                    ) : (
                      <textarea
                        rows={4}
                        value={chosen[0] ?? ''}
                        onChange={(e) =>
                          setAnswersMap((prev) => ({
                            ...prev,
                            [q.id]: e.target.value.trim() ? [e.target.value] : [],
                          }))
                        }
                        onBlur={() =>
                          saveMutation.mutate({ values: answersMap, assets: assetIdsMap })
                        }
                        placeholder="Nhập câu trả lời của bạn..."
                        className="w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5 text-sm text-[var(--text-primary)]"
                      />
                    )}
                  </Card>
                )
              })}

              <div className="hidden lg:flex items-center justify-between pt-2">
                <Button
                  variant="outline"
                  disabled={sameGroupIndices[0] <= 0}
                  onClick={() => jumpGroup(-1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Nhóm / Câu trước
                </Button>
                <Button
                  variant="secondary"
                  disabled={sameGroupIndices[sameGroupIndices.length - 1] >= questions.length - 1}
                  onClick={() => jumpGroup(1)}
                >
                  Nhóm / Câu tiếp
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* RIGHT QUESTION PALETTE (Desktop sticky sidebar; mobile uses Bottom Sheet Drawer below) */}
            <aside className="hidden lg:block">
              <Card className="p-5 space-y-4 lg:sticky lg:top-20">
                <div>
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">Bảng chuyển câu</h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Bấm số câu để nhảy nhanh theo Part
                  </p>
                </div>

                <div className="space-y-3.5 max-h-[50vh] overflow-y-auto pr-1">
                  {partSummaries.map((ps) => {
                    const partQuestions = questions
                      .map((q, idx) => ({ q, idx }))
                      .filter(({ q }) => getQuestionSection(q).key === ps.section.key)
                    return (
                      <div key={ps.section.key} className="space-y-1.5">
                        {partSummaries.length > 1 && (
                          <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                            {ps.section.label}
                          </p>
                        )}
                        <div className="grid grid-cols-5 gap-2">
                          {partQuestions.map(({ q, idx }) => {
                            const isAnswered =
                              (answersMap[q.id]?.length ?? 0) > 0 || Boolean(assetIdsMap[q.id])
                            const isCurrent = idx === activeIndex
                            const isFlagged = Boolean(flagged[q.id])
                            return (
                              <button
                                key={q.id}
                                type="button"
                                onClick={() => setActiveIndex(idx)}
                                aria-label={`Câu ${idx + 1}${isAnswered ? ', đã trả lời' : ', chưa trả lời'}${isFlagged ? ', đã đánh dấu' : ''}`}
                                className={cn(
                                  'relative font-mono-num flex h-9.5 items-center justify-center rounded-xl border text-xs font-bold transition-all cursor-pointer',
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
                      </div>
                    )
                  })}
                </div>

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

      {/* Mobile Sticky Bottom Exam Navigation Bar (< lg) */}
      {questions.length > 0 && (
        <div
          className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-default)] bg-[var(--bg-surface)]/95 px-3 py-2.5 backdrop-blur-md lg:hidden"
          style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))' }}
        >
          <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={sameGroupIndices[0] <= 0}
              onClick={() => jumpGroup(-1)}
              className="flex-1 justify-center"
            >
              <ChevronLeft className="h-4 w-4" />
              Trước
            </Button>

            <Button
              size="sm"
              variant="secondary"
              onClick={() => setMobilePaletteOpen(true)}
              className="flex-[1.3] justify-center font-mono-num"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Bảng câu ({answeredCount}/{questions.length})
            </Button>

            <Button
              size="sm"
              variant="outline"
              disabled={sameGroupIndices[sameGroupIndices.length - 1] >= questions.length - 1}
              onClick={() => jumpGroup(1)}
              className="flex-1 justify-center"
            >
              Tiếp
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Mobile Question Palette Bottom Sheet */}
      {mobilePaletteOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center lg:hidden">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setMobilePaletteOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Bảng chuyển câu hỏi"
            className="relative z-10 w-full max-w-lg rounded-t-[28px] border-t border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-2xl space-y-4 max-h-[80vh] flex flex-col"
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Bảng chuyển câu ({answeredCount}/{questions.length})
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Chọn nhanh câu muốn làm theo từng phần
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(false)}
                aria-label="Đóng bảng chuyển câu"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3.5 pr-1">
              {partSummaries.map((ps) => {
                const partQuestions = questions
                  .map((q, idx) => ({ q, idx }))
                  .filter(({ q }) => getQuestionSection(q).key === ps.section.key)
                return (
                  <div key={ps.section.key} className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      {ps.section.label} ({ps.answered}/{ps.total})
                    </p>
                    <div className="grid grid-cols-6 gap-2">
                      {partQuestions.map(({ q, idx }) => {
                        const isAnswered =
                          (answersMap[q.id]?.length ?? 0) > 0 || Boolean(assetIdsMap[q.id])
                        const isCurrent = idx === activeIndex
                        const isFlagged = Boolean(flagged[q.id])
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => {
                              setActiveIndex(idx)
                              setMobilePaletteOpen(false)
                            }}
                            className={cn(
                              'relative font-mono-num flex h-10 items-center justify-center rounded-xl border text-xs font-bold cursor-pointer',
                              isCurrent
                                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                                : isAnswered
                                  ? 'border-[var(--status-success)]/40 bg-[var(--status-success-bg)] text-[var(--status-success)]'
                                  : 'border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]',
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
                  </div>
                )
              })}
            </div>

            <Button
              className="w-full justify-center"
              disabled={submitMutation.isPending}
              onClick={() => {
                setMobilePaletteOpen(false)
                setConfirmOpen(true)
              }}
            >
              <Send className="h-3.5 w-3.5" />
              Nộp bài ({answeredCount}/{questions.length})
            </Button>
          </div>
        </div>
      )}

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
                Số câu đã trả lời:{' '}
                <strong className="font-mono-num text-[var(--status-success)]">{answeredCount}</strong> /{' '}
                {questions.length}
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

function ExamImageStimulus({
  resource,
  part,
}: {
  resource: Resource
  part?: number
}) {
  const [imgUrl, setImgUrl] = useState<string | null>(resource.url ?? null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retried, setRetried] = useState(false)

  const loadImageUrl = async () => {
    if (API_MODE !== 'http' || !resource.assetId) return
    setLoading(true)
    setError(null)
    try {
      const acc = await learningService.requestAccess(resource.assetId, { action: 'view' })
      setImgUrl(acc.url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải ảnh đề thi.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setRetried(false)
    if (API_MODE === 'http' && resource.assetId) {
      void loadImageUrl()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resource.assetId])

  if (API_MODE === 'http') {
    return (
      <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 space-y-2 text-center">
        {loading ? (
          <p className="py-10 text-xs text-[var(--text-muted)]">Đang tải ảnh câu hỏi...</p>
        ) : error ? (
          <div className="py-6 space-y-2">
            <p className="text-xs text-[var(--status-danger)]">{error}</p>
            <Button size="sm" variant="outline" onClick={() => void loadImageUrl()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Tải lại ảnh
            </Button>
          </div>
        ) : imgUrl ? (
          <img
            src={imgUrl}
            alt={resource.title}
            onError={async () => {
              if (!retried && resource.assetId) {
                setRetried(true)
                await loadImageUrl()
              } else {
                setError('Liên kết ảnh đã hết hạn hoặc không khả dụng.')
              }
            }}
            className="mx-auto max-h-72 w-full rounded-xl object-contain"
          />
        ) : null}
        <p className="text-xs text-[var(--text-secondary)]">{resource.title}</p>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-6 text-center space-y-2.5">
      <div className="mx-auto flex h-28 w-full max-w-sm flex-col items-center justify-center rounded-xl bg-[var(--bg-muted)] border border-dashed border-[var(--border-strong)] p-4">
        <ImageIcon className="h-8 w-8 text-[var(--brand-primary)]" />
        <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">{resource.title}</p>
        <span className="mt-1 text-[11px] text-[var(--text-muted)]">
          {part
            ? `Ảnh minh họa Part ${part} (chế độ mô phỏng)`
            : 'Ảnh đề thi Speaking / Writing (chế độ mô phỏng)'}
        </span>
      </div>
    </div>
  )
}

function ExamAudioStimulus({
  resource,
  strictOnce,
  alreadyPlayed,
  onFinishedOnce,
}: {
  resource: Resource
  strictOnce: boolean
  alreadyPlayed: boolean
  onFinishedOnce: () => void
}) {
  const id = resource.assetId ?? resource.title
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [streamUrl, setStreamUrl] = useState<string | null>(resource.url ?? null)
  const [audioError, setAudioError] = useState<string | null>(null)
  const [retried, setRetried] = useState(false)

  const {
    activeAudioId,
    isPlaying,
    currentSeconds,
    durationSeconds,
    positionsByAssetId,
    durationsByAssetId,
    selectTrack,
    setTrackPosition,
    setPlaying,
    togglePlay,
    seekTo,
    tick,
  } = useMediaStore()

  const isCurrent = activeAudioId === id
  const dur = isCurrent
    ? durationSeconds
    : (durationsByAssetId[id] ?? resource.durationSeconds ?? 35)
  const curSec = isCurrent ? currentSeconds : (positionsByAssetId[id] ?? 0)

  // Mock mode only: simulated playback timer
  useEffect(() => {
    if (API_MODE !== 'mock') return
    if (!isPlaying || !isCurrent) return
    const timer = window.setInterval(() => {
      tick(0.5)
    }, 500)
    return () => window.clearInterval(timer)
  }, [isPlaying, isCurrent, tick])

  // Real HTTP mode: re-acquire URL if this exam audio remounts while active
  useEffect(() => {
    if (API_MODE !== 'http') return
    if (!isCurrent || streamUrl || !resource.assetId) return
    void fetchStreamUrl()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCurrent, streamUrl, resource.assetId])

  // Real HTTP mode: sync HTML5 <audio> play/pause
  useEffect(() => {
    if (API_MODE !== 'http') return
    const el = audioRef.current
    if (!el || !streamUrl || !isCurrent) return
    if (isPlaying) {
      void el.play().catch(() => setPlaying(false))
    } else {
      el.pause()
    }
  }, [isCurrent, isPlaying, streamUrl, setPlaying])

  useEffect(() => {
    if (strictOnce && isCurrent && currentSeconds >= durationSeconds && durationSeconds > 0) {
      onFinishedOnce()
    }
  }, [strictOnce, isCurrent, currentSeconds, durationSeconds, onFinishedOnce])

  const fetchStreamUrl = async (): Promise<string | null> => {
    if (!resource.assetId) return resource.url ?? null
    try {
      const acc = await learningService.requestAccess(resource.assetId, { action: 'view' })
      setStreamUrl(acc.url)
      setAudioError(null)
      return acc.url
    } catch (err) {
      if (isApiError(err) && err.status === 403) {
        useMediaStore.getState().stopAll()
      }
      setPlaying(false)
      setAudioError(err instanceof Error ? err.message : 'Không thể lấy liên kết phát audio.')
      return null
    }
  }

  const handleToggle = async () => {
    if (API_MODE === 'http' && !streamUrl && resource.assetId) {
      const url = await fetchStreamUrl()
      if (!url) return
      if (!isCurrent) {
        selectTrack(id, resource.title, resource.durationSeconds ?? 35, true)
      } else {
        setPlaying(true)
      }
      return
    }
    if (!isCurrent) {
      selectTrack(id, resource.title, resource.durationSeconds ?? 35, true)
    } else {
      togglePlay()
    }
  }

  const handleSeek = (sec: number) => {
    const clamped = Math.max(0, Math.min(sec, dur))
    if (API_MODE === 'http' && audioRef.current && isCurrent) {
      audioRef.current.currentTime = clamped
    }
    seekTo(clamped)
  }

  const locked = strictOnce && alreadyPlayed

  return (
    <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 space-y-2.5">
      {API_MODE === 'http' && isCurrent && streamUrl && (
        <audio
          key={id}
          ref={audioRef}
          src={streamUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const el = e.currentTarget
            const store = useMediaStore.getState()
            const saved = store.positionsByAssetId[id] ?? 0
            if (saved > 0 && Number.isFinite(el.duration) && saved < el.duration - 0.5) {
              el.currentTime = saved
            }
            setTrackPosition(id, el.currentTime, el.duration)
            if (store.activeAudioId === id && store.isPlaying) {
              void el.play().catch(() => setPlaying(false))
            }
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget
            setTrackPosition(id, el.currentTime, el.duration)
          }}
          onEnded={() => {
            setPlaying(false)
            if (strictOnce) onFinishedOnce()
          }}
          onError={async () => {
            if (!retried && resource.assetId) {
              setRetried(true)
              await fetchStreamUrl()
            } else {
              setPlaying(false)
              setAudioError('Không thể phát tệp audio đề thi.')
            }
          }}
        />
      )}

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[var(--text-primary)] truncate">{resource.title}</span>
        {locked ? (
          <Badge tone="warning">Đã nghe đủ 1 lần (Thi thật)</Badge>
        ) : API_MODE === 'mock' ? (
          <Badge tone="info">Audio mô phỏng</Badge>
        ) : null}
      </div>

      {audioError && (
        <p className="text-xs text-[var(--status-danger)]">{audioError}</p>
      )}

      <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap sm:gap-3">
        <Button size="sm" disabled={locked} onClick={() => void handleToggle()}>
          {locked ? (
            <>
              <Lock className="h-3.5 w-3.5" /> Đã khóa
            </>
          ) : isCurrent && isPlaying ? (
            <>
              <Pause className="h-3.5 w-3.5" /> Tạm dừng
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" /> Phát audio
            </>
          )}
        </Button>

        {!strictOnce && (
          <Button
            size="icon"
            variant="outline"
            aria-label="Tua lùi 5 giây"
            onClick={() => handleSeek(curSec - 5)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        )}

        <input
          type="range"
          min={0}
          max={dur}
          step={0.5}
          disabled={strictOnce}
          value={curSec}
          onChange={(e) => {
            const target = Number(e.target.value)
            if (!isCurrent) selectTrack(id, resource.title, dur, false)
            handleSeek(target)
          }}
          aria-label="Tiến trình audio bài thi"
          className="min-w-[120px] flex-1 accent-[var(--brand-primary)] disabled:opacity-60 cursor-pointer"
        />

        <span className="font-mono-num text-xs text-[var(--text-muted)] shrink-0">
          {formatClock(curSec)} / {formatClock(dur)}
        </span>
      </div>
    </div>
  )
}
