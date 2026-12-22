import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Keyboard,
  Layers,
  Lightbulb,
  ListChecks,
  Maximize2,
  Minimize2,
  PenLine,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  Volume2,
} from 'lucide-react'
import { learningService } from '@/api/service'
import {
  isApiError,
  type Card as FlashCard,
  type CardOutcome,
  type DeckCompletion,
  type DeckGroup,
  type ReviewInput,
} from '@/api/types'
import { Badge, Button, Card, ProgressBar } from '@/components/ui/Primitives'
import { EmptyState, ErrorState, ForbiddenState, PageSkeleton } from '@/components/feedback/StateViews'
import {
  FlashcardMultipleChoiceMode,
  FlashcardWriteMode,
  type DeckRoundStatus,
} from './FlashcardPracticeModes'
import { useActiveStudyTimer } from '@/lib/studyTimer'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

const RATINGS: Array<{
  id: ReviewInput['rating']
  key: string
  label: string
  interval: string
  toneClass: string
}> = [
    {
      id: 'again',
      key: '1',
      label: 'Quên',
      interval: '10 phút',
      toneClass:
        'border-[var(--status-danger)]/35 bg-[var(--status-danger-bg)] text-[var(--status-danger)] hover:border-[var(--status-danger)]',
    },
    {
      id: 'hard',
      key: '2',
      label: 'Khó',
      interval: '12 giờ',
      toneClass:
        'border-[var(--status-warning)]/35 bg-[var(--status-warning-bg)] text-[var(--status-warning)] hover:border-[var(--status-warning)]',
    },
    {
      id: 'good',
      key: '3',
      label: 'Tốt',
      interval: '3 ngày',
      toneClass:
        'border-[var(--brand-primary)]/35 bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] hover:border-[var(--brand-primary)]',
    },
    {
      id: 'easy',
      key: '4',
      label: 'Dễ',
      interval: '7 ngày',
      toneClass:
        'border-[var(--status-success)]/35 bg-[var(--status-success-bg)] text-[var(--status-success)] hover:border-[var(--status-success)]',
    },
  ]

function speakEnglish(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  u.rate = 0.92
  window.speechSynthesis.speak(u)
}

export function FlashcardStudyPage() {
  const { activityId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const isPersonal = activityId === 'personal'
  const isMulti = activityId === 'multi'
  const decksParam = searchParams.get('decks') ?? ''
  const fromCourseId = searchParams.get('fromCourse')
  const customTitle = searchParams.get('title')
  const multiDeckIds = useMemo(
    () =>
      decksParam
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [decksParam],
  )

  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const [studyMode, setStudyMode] = useState<'flip' | 'mc' | 'write'>('flip')
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [showHint, setShowHint] = useState(false)
  const [swapSides, setSwapSides] = useState(false)
  const [shuffledOrder, setShuffledOrder] = useState<string[] | null>(null)
  const [starredIds, setStarredIds] = useState<Record<string, boolean>>({})
  const [starredOnly, setStarredOnly] = useState(false)
  const [trackSrsMode, setTrackSrsMode] = useState(true)
  const [focusMode, setFocusMode] = useState(false)
  const [showTermsList, setShowTermsList] = useState(true)
  const [ratedMap, setRatedMap] = useState<Record<string, ReviewInput['rating']>>({})
  const [revealedMap, setRevealedMap] = useState<Record<string, boolean>>({})
  const [roundStatusesMap, setRoundStatusesMap] = useState<Record<string, DeckRoundStatus>>({})
  const [lastScheduledText, setLastScheduledText] = useState<string | null>(null)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)

  // C06 round tracking refs (per-deck idempotent eventId & outcome coverage)
  const roundVersionRef = useRef(1)
  const completedDecksInRoundRef = useRef<Set<string>>(new Set())
  const pendingEventIdsRef = useRef<Map<string, string>>(new Map())
  const quizOutcomesRef = useRef<Record<string, CardOutcome>>({})
  const resolvedCourseRunsRef = useRef<Record<string, string>>({})

  const targetDeckIds = useMemo(
    () => (isPersonal ? [] : isMulti ? multiDeckIds : activityId ? [activityId] : []),
    [isPersonal, isMulti, multiDeckIds, activityId],
  )

  const cardsQuery = useQuery<{ groups: DeckGroup[]; cards: FlashCard[] }>({
    queryKey: ['flashcards', activityId, decksParam],
    retry: false,
    queryFn: async () => {
      if (isPersonal) {
        const cards = await learningService.personalCards()
        return { groups: [], cards }
      }
      if (targetDeckIds.length === 0) return { groups: [], cards: [] }
      // C05: Use listCardsBatch for both single and merged decks so direct links & F5 have full runId/courseId context
      const groups = await learningService.listCardsBatch(targetDeckIds)
      const dedup = new Map<string, FlashCard>()
      for (const g of groups) {
        for (const card of g.cards) {
          if (!dedup.has(card.id)) dedup.set(card.id, card)
        }
      }
      return { groups, cards: Array.from(dedup.values()) }
    },
    enabled: Boolean(activityId),
  })

  // C05: Clear related caches immediately when 403 occurs on a batch
  useEffect(() => {
    if (cardsQuery.isError && isApiError(cardsQuery.error) && cardsQuery.error.status === 403) {
      queryClient.removeQueries({ queryKey: ['flashcard-decks'] })
      void queryClient.invalidateQueries({ queryKey: ['courses'] })
      void queryClient.invalidateQueries({ queryKey: ['outline'] })
    }
  }, [cardsQuery.isError, cardsQuery.error, queryClient])

  const deckGroups = cardsQuery.data?.groups ?? []
  const rawCards = cardsQuery.data?.cards ?? []

  const cardToGroupMap = useMemo(() => {
    const map = new Map<string, DeckGroup>()
    for (const g of deckGroups) {
      for (const c of g.cards) {
        if (!map.has(c.id)) map.set(c.id, g)
      }
    }
    return map
  }, [deckGroups])

  const studyCards: FlashCard[] = useMemo(() => {
    let list = [...rawCards]
    if (shuffledOrder) {
      const orderIdx = new Map(shuffledOrder.map((id, i) => [id, i]))
      list.sort((a, b) => (orderIdx.get(a.id) ?? 999) - (orderIdx.get(b.id) ?? 999))
    }
    if (starredOnly) {
      list = list.filter((c) => starredIds[c.id])
    }
    return list
  }, [rawCards, shuffledOrder, starredOnly, starredIds])

  const finished = studyCards.length > 0 && index >= studyCards.length
  const currentCard = !finished ? studyCards[index] : undefined
  const starredCount = Object.values(starredIds).filter(Boolean).length

  const ensureRunIdForGroup = useCallback(async (group: DeckGroup): Promise<string> => {
    if (group.runId) return group.runId
    const cached = resolvedCourseRunsRef.current[group.courseId]
    if (cached) return cached
    const run = await learningService.startRun(group.courseId, {
      kind: 'course',
      targetId: group.courseId,
    })
    resolvedCourseRunsRef.current[group.courseId] = run.id
    return run.id
  }, [])

  // Real active study timer (C06): pauses on hidden tab or >60s idle, periodic save <= 120s
  const activeGroupForTimer =
    (currentCard ? cardToGroupMap.get(currentCard.id) : undefined) ?? deckGroups[0]

  const studyTimer = useActiveStudyTimer({
    enabled: !isPersonal && deckGroups.length > 0 && !cardsQuery.isLoading && !cardsQuery.isError,
    allowBackgroundMedia: false,
    flushIntervalSeconds: 60,
    onPeriodicFlush: async (elapsedSeconds, eventId) => {
      if (!activeGroupForTimer) return
      const runId = await ensureRunIdForGroup(activeGroupForTimer)
      await learningService.saveProgress(activeGroupForTimer.activityId, {
        runId,
        eventId,
        elapsedSeconds,
        action: 'save',
      })
    },
  })

  const completeDeckGroup = useCallback(
    async (group: DeckGroup, deckCompletion: DeckCompletion) => {
      if (isPersonal || starredOnly || group.cards.length === 0) return
      const roundKey = `${roundVersionRef.current}:${group.activityId}`
      if (completedDecksInRoundRef.current.has(roundKey)) return
      completedDecksInRoundRef.current.add(roundKey)

      const eventId = pendingEventIdsRef.current.get(roundKey) ?? crypto.randomUUID()
      pendingEventIdsRef.current.set(roundKey, eventId)
      const elapsedSeconds = studyTimer.consumeSeconds()

      try {
        const runId = await ensureRunIdForGroup(group)
        const updated = await learningService.saveProgress(group.activityId, {
          runId,
          eventId,
          elapsedSeconds,
          action: 'complete',
          deckCompletion,
        })
        pendingEventIdsRef.current.delete(roundKey)
        setRoundStatusesMap((prev) => ({
          ...prev,
          [group.activityId]: {
            activityId: group.activityId,
            completed: updated.completed,
            lastDeckScorePercent: updated.lastDeckScorePercent ?? null,
            minScorePercent: updated.minScorePercent,
          },
        }))

        if (deckCompletion.mode !== 'flip' && updated.minScorePercent != null && !updated.completed) {
          pushToast({
            tone: 'warning',
            title: `Chưa đạt ngưỡng ${updated.minScorePercent}%`,
            description: `Điểm lượt này: ${updated.lastDeckScorePercent ?? 0}%. Bạn có thể ôn lại để đạt ngưỡng hoàn thành.`,
          })
        } else {
          pushToast({
            tone: 'success',
            title: 'Đã ghi nhận hoàn thành bộ thẻ',
            description:
              updated.lastDeckScorePercent != null
                ? `Điểm lượt này: ${updated.lastDeckScorePercent}% · Tiến độ khóa học đã cập nhật.`
                : 'Tiến độ khóa học đã được cập nhật.',
          })
        }

        void queryClient.invalidateQueries({ queryKey: ['flashcard-decks'] })
        void queryClient.invalidateQueries({ queryKey: ['outline', group.courseId] })
        void queryClient.invalidateQueries({ queryKey: ['lesson', group.lessonId] })
        void queryClient.invalidateQueries({ queryKey: ['courses'] })
        void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      } catch (err) {
        completedDecksInRoundRef.current.delete(roundKey)
        studyTimer.restoreSeconds(elapsedSeconds)
        if (isApiError(err) && err.status === 422) {
          pendingEventIdsRef.current.delete(roundKey)
          pushToast({
            tone: 'warning',
            title: 'Cấu trúc bộ thẻ đã thay đổi',
            description: 'Đang tải lại danh sách thẻ mới nhất...',
          })
          void cardsQuery.refetch()
          return
        }
        pushToast({
          tone: 'danger',
          title: 'Không thể lưu tiến độ hoàn thành bộ thẻ',
          description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        })
      }
    },
    [isPersonal, starredOnly, studyTimer, ensureRunIdForGroup, pushToast, queryClient, cardsQuery],
  )

  const resetC06Round = useCallback(() => {
    roundVersionRef.current += 1
    completedDecksInRoundRef.current.clear()
    pendingEventIdsRef.current.clear()
    quizOutcomesRef.current = {}
    setRatedMap({})
    setRevealedMap({})
    setRoundStatusesMap({})
  }, [])

  // Record reveal when answer face is opened in Flip mode (Rule 2A)
  const handleToggleFlip = useCallback(() => {
    setFlipped((prev) => {
      const next = !prev
      if (next && currentCard) {
        setRevealedMap((rm) => (rm[currentCard.id] ? rm : { ...rm, [currentCard.id]: true }))
      }
      return next
    })
  }, [currentCard])

  // C06 Flip completion watcher (Rule 1A: SRS ON -> all cards rated incl. again; Rule 2A: SRS OFF -> all cards revealed)
  useEffect(() => {
    if (studyMode !== 'flip' || isPersonal || starredOnly || deckGroups.length === 0) return
    const direction: DeckCompletion['direction'] = swapSides ? 'backToFront' : 'frontToBack'
    for (const group of deckGroups) {
      if (group.cards.length === 0) continue
      const roundKey = `${roundVersionRef.current}:${group.activityId}`
      if (completedDecksInRoundRef.current.has(roundKey)) continue

      const allEligible = trackSrsMode
        ? group.cards.every((c) => Boolean(ratedMap[c.id]))
        : group.cards.every((c) => Boolean(revealedMap[c.id]))

      if (allEligible) {
        void completeDeckGroup(group, {
          mode: 'flip',
          direction,
          srsEnabled: trackSrsMode,
          outcomes: group.cards.map((c) => ({ cardId: c.id })),
        })
      }
    }
  }, [
    studyMode,
    isPersonal,
    starredOnly,
    deckGroups,
    trackSrsMode,
    ratedMap,
    revealedMap,
    swapSides,
    completeDeckGroup,
  ])

  // C06 MC & Write outcome recorder (Rule 3C: full-deck coverage -> server scores & applies minScorePercent)
  const handleRecordQuizOutcome = useCallback(
    (
      cardId: string,
      outcome: CardOutcome,
      mode: 'mc' | 'write',
      direction: 'frontToBack' | 'backToFront',
    ) => {
      if (isPersonal || starredOnly) return
      quizOutcomesRef.current[cardId] = outcome
      const group = cardToGroupMap.get(cardId)
      if (!group || group.cards.length === 0) return
      const allAnswered = group.cards.every((c) => Boolean(quizOutcomesRef.current[c.id]))
      if (allAnswered) {
        void completeDeckGroup(group, {
          mode,
          direction,
          srsEnabled: trackSrsMode,
          outcomes: group.cards.map((c) => quizOutcomesRef.current[c.id]),
        })
      }
    },
    [isPersonal, starredOnly, cardToGroupMap, trackSrsMode, completeDeckGroup],
  )

  const rateMutation = useMutation({
    mutationFn: ({ cardId, rating }: { cardId: string; rating: ReviewInput['rating'] }) =>
      learningService.rateCard(cardId, { rating }),
    onSuccess: (review, vars) => {
      const nextDate = new Date(review.dueAt).toLocaleString('vi-VN')
      setRatedMap((prev) => ({ ...prev, [vars.cardId]: vars.rating }))
      setRevealedMap((prev) => ({ ...prev, [vars.cardId]: true }))
      setLastScheduledText(`Đã lên lịch ôn lại "${review.title}" vào ${nextDate}`)
      if (studyMode === 'flip') {
        setFlipped(false)
        setShowHint(false)
        setIndex((i) => i + 1)
      }
      void queryClient.invalidateQueries({ queryKey: ['reviews'] })
      void queryClient.invalidateQueries({ queryKey: ['flashcard-decks'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (err) => {
      pushToast({
        tone: 'danger',
        title: 'Không thể lưu đánh giá thẻ',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    },
  })

  const handleRate = useCallback(
    (rating: ReviewInput['rating']) => {
      if (!currentCard || rateMutation.isPending || !trackSrsMode) return
      rateMutation.mutate({ cardId: currentCard.id, rating })
    },
    [currentCard, rateMutation, trackSrsMode],
  )

  const goPrev = useCallback(() => {
    setFlipped(false)
    setShowHint(false)
    setIndex((i) => Math.max(0, i - 1))
  }, [])

  const goNext = useCallback(() => {
    setFlipped(false)
    setShowHint(false)
    setIndex((i) => Math.min(studyCards.length, i + 1))
  }, [studyCards.length])

  const handleShuffle = () => {
    if (shuffledOrder) {
      setShuffledOrder(null)
      setIndex(0)
      setFlipped(false)
      pushToast({ tone: 'info', title: 'Đã tắt trộn thẻ — quay về thứ tự gốc' })
      return
    }
    const ids = rawCards.map((c) => c.id)
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
        ;[ids[i], ids[j]] = [ids[j], ids[i]]
    }
    setShuffledOrder(ids)
    setIndex(0)
    setFlipped(false)
    pushToast({ tone: 'success', title: 'Đã trộn ngẫu nhiên bộ thẻ' })
  }

  const toggleStar = (cardId: string) => {
    setStarredIds((prev) => ({ ...prev, [cardId]: !prev[cardId] }))
  }

  // Quizlet Keyboard Shortcuts: Space = flip, ←/→ = prev/next, 1-4 = SRS rate (only active in Flip mode)
  useEffect(() => {
    if (studyMode !== 'flip') return
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return

      if (e.code === 'Space') {
        e.preventDefault()
        if (!finished && currentCard) handleToggleFlip()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        goPrev()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        if (!finished) goNext()
      } else if (trackSrsMode && flipped && !finished) {
        if (e.key === '1') handleRate('again')
        if (e.key === '2') handleRate('hard')
        if (e.key === '3') handleRate('good')
        if (e.key === '4') handleRate('easy')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [studyMode, flipped, finished, currentCard, trackSrsMode, handleRate, goPrev, goNext, handleToggleFlip])

  if (cardsQuery.isLoading) return <PageSkeleton cards={1} />
  if (cardsQuery.isError) {
    if (isApiError(cardsQuery.error) && cardsQuery.error.status === 403) {
      return (
        <ForbiddenState
          title="Không có quyền truy cập bộ thẻ này (403)"
          description={cardsQuery.error.message}
          action={
            <Link to="/flashcards">
              <Button variant="outline">Quay về danh sách Flashcard</Button>
            </Link>
          }
        />
      )
    }
    return (
      <ErrorState
        message={
          cardsQuery.error instanceof Error
            ? cardsQuery.error.message
            : 'Không thể tải danh sách thẻ Flashcard.'
        }
        onRetry={() => void cardsQuery.refetch()}
      />
    )
  }

  const reviewedCount = Object.keys(ratedMap).length
  const revealedCount = Object.keys(revealedMap).length
  const roundStatuses = Object.values(roundStatusesMap)
  const progressPercent =
    studyCards.length === 0
      ? 100
      : Math.min(100, Math.round((Math.min(index, studyCards.length) / studyCards.length) * 100))

  const frontText = currentCard ? (swapSides ? currentCard.back : currentCard.front) : ''
  const backText = currentCard ? (swapSides ? currentCard.front : currentCard.back) : ''
  const hintText = currentCard
    ? swapSides
      ? `Bắt đầu bằng "${currentCard.front.slice(0, 2)}..." (${currentCard.front.length} ký tự)`
      : currentCard.example
        ? `Ví dụ: "${currentCard.example}"`
        : `Nghĩa bắt đầu bằng "${currentCard.back.slice(0, 3)}..."`
    : ''

  return (
    <div className={cn('mx-auto space-y-6', focusMode ? 'max-w-4xl' : 'max-w-3xl')}>
      <h1 className="sr-only">
        {customTitle
          ? `Ôn tập Flashcard — ${customTitle}`
          : isPersonal
            ? 'Ôn tập Flashcard — Sổ từ cá nhân'
            : 'Ôn tập Flashcard'}
      </h1>

      {/* Quizlet-style Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to={fromCourseId ? `/courses/${fromCourseId}` : '/flashcards'}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
          >
            <ArrowLeft className="h-4 w-4" />
            {fromCourseId ? 'Quay về khóa học Flashcard' : 'Quay về Flashcard'}
          </Link>
          {fromCourseId && (
            <Link
              to="/flashcards"
              className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--brand-primary)]"
            >
              · Trang Flashcard
            </Link>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(isMulti || customTitle) && (
            <Badge tone="brand">
              {customTitle || `Ôn gộp ${multiDeckIds.length} phần`}
            </Badge>
          )}
          <span className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
            {studyCards.length === 0 ? '0 / 0' : `${Math.min(index + 1, studyCards.length)} / ${studyCards.length}`}
          </span>
          <Badge tone="neutral" className="hidden sm:inline-flex">
            <Keyboard className="h-3.5 w-3.5" />
            Space lật · ←/→ chuyển · 1–4 SRS
          </Badge>
          {starredCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setStarredOnly((v) => !v)
                setIndex(0)
                setFlipped(false)
              }}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
                starredOnly
                  ? 'border-[var(--status-warning)] bg-[var(--status-warning-bg)] text-[var(--status-warning)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
              )}
            >
              <Star className={cn('h-3.5 w-3.5', starredOnly && 'fill-current')} />
              Thẻ gắn sao ({starredCount})
            </button>
          )}
        </div>
      </div>

      {/* Quizlet Study Mode Switcher (Lật thẻ 3D · Trắc nghiệm · Gõ chữ / Điền chỗ trống) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] p-1 shadow-xs">
          {(
            [
              { id: 'flip', label: 'Lật thẻ 3D', Icon: Layers },
              { id: 'mc', label: 'Trắc nghiệm', Icon: ListChecks },
              { id: 'write', label: 'Gõ chữ & Điền từ', Icon: PenLine },
            ] as const
          ).map((m) => {
            const Icon = m.Icon
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setStudyMode(m.id)
                  resetC06Round()
                  setIndex(0)
                  setFlipped(false)
                  // Auto-hide terms list in quiz modes (MC & Write) so answers aren't spoiled below!
                  if (m.id !== 'flip') {
                    setShowTermsList(false)
                  }
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                  studyMode === m.id
                    ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {m.label}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={trackSrsMode}
              onChange={(e) => setTrackSrsMode(e.target.checked)}
              aria-label="Bật hoặc tắt theo dõi SRS"
              className="h-3.5 w-3.5 accent-[var(--brand-primary)] cursor-pointer"
            />
            SRS {trackSrsMode ? 'Bật' : 'Tắt'}
          </label>

          {studyMode !== 'write' && (
            <Button
              size="sm"
              variant={swapSides ? 'secondary' : 'outline'}
              onClick={() => {
                setSwapSides((s) => !s)
                setFlipped(false)
              }}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              {swapSides ? 'Việt → Anh' : 'Anh → Việt'}
            </Button>
          )}
        </div>
      </div>

      {studyMode === 'mc' && studyCards.length > 0 ? (
        <FlashcardMultipleChoiceMode
          cards={studyCards}
          swapSides={swapSides}
          srsEnabled={trackSrsMode}
          isPartialSubset={starredOnly || isPersonal}
          roundStatuses={roundStatuses}
          onRateCard={(cardId, rating) => {
            if (trackSrsMode) rateMutation.mutate({ cardId, rating })
          }}
          onRecordOutcome={handleRecordQuizOutcome}
          onResetRound={resetC06Round}
        />
      ) : studyMode === 'write' && studyCards.length > 0 ? (
        <FlashcardWriteMode
          cards={studyCards}
          srsEnabled={trackSrsMode}
          isPartialSubset={starredOnly || isPersonal}
          roundStatuses={roundStatuses}
          onRateCard={(cardId, rating) => {
            if (trackSrsMode) rateMutation.mutate({ cardId, rating })
          }}
          onRecordOutcome={handleRecordQuizOutcome}
          onResetRound={resetC06Round}
        />
      ) : (
        <>
      {/* Slim Top Progress Bar */}
      <ProgressBar percent={progressPercent} />

      {studyCards.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6 text-[var(--brand-primary)]" />}
          title={starredOnly ? 'Chưa có thẻ nào được gắn sao' : 'Chưa có thẻ trong bộ này'}
          description={
            starredOnly
              ? 'Hãy tắt bộ lọc thẻ gắn sao hoặc bấm biểu tượng ngôi sao trên thẻ để đánh dấu từ cần ôn kỹ.'
              : 'Bạn có thể thêm từ mới vào sổ từ cá nhân hoặc chọn bộ thẻ khác.'
          }
          action={
            starredOnly ? (
              <Button onClick={() => setStarredOnly(false)}>Xem tất cả thẻ</Button>
            ) : (
              <Link to="/flashcards">
                <Button>Về trang Flashcard</Button>
              </Link>
            )
          }
        />
      ) : finished ? (
        /* Completion Summary Card */
        <Card className="p-10 text-center space-y-5">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[var(--status-success-bg)] text-[var(--status-success)]">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold text-[var(--text-primary)]">
              Tuyệt vời! Bạn đã ôn hết bộ thẻ
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Hoàn thành {studyCards.length} thẻ ·{' '}
              {trackSrsMode
                ? `Đã đánh giá SRS ${reviewedCount} thẻ`
                : `Đã lật đáp án ${revealedCount} thẻ (tắt SRS)`}{' '}
              · Gắn sao {starredCount} thẻ.
            </p>
            {roundStatuses.length > 0 && !starredOnly && !isPersonal && (
              <div className="pt-1 flex flex-wrap justify-center gap-1.5">
                {roundStatuses.map((st) => (
                  <Badge key={st.activityId} tone={st.completed ? 'success' : 'warning'}>
                    {st.completed ? 'Đã lưu hoàn thành bộ thẻ' : 'Chưa đủ điều kiện hoàn thành'}
                  </Badge>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <Button
              variant="secondary"
              onClick={() => {
                resetC06Round()
                setIndex(0)
                setFlipped(false)
                setShowHint(false)
              }}
            >
              <RotateCcw className="h-4 w-4" />
              Ôn lại từ đầu
            </Button>
            {starredCount > 0 && !starredOnly && (
              <Button
                variant="outline"
                onClick={() => {
                  setStarredOnly(true)
                  setIndex(0)
                  setFlipped(false)
                }}
              >
                <Star className="h-4 w-4 text-[var(--status-warning)] fill-current" />
                Chỉ ôn {starredCount} thẻ gắn sao
              </Button>
            )}
            <Link to="/flashcards">
              <Button>Quay về trang Flashcard</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Quizlet 3D Flip Card Stage (supports touch swipe left/right on mobile!) */}
          <div
            className="flashcard-scene touch-pan-y"
            onTouchStart={(e) => {
              const t = e.touches[0]
              touchStartRef.current = { x: t.clientX, y: t.clientY }
            }}
            onTouchEnd={(e) => {
              if (!touchStartRef.current) return
              const t = e.changedTouches[0]
              const dx = t.clientX - touchStartRef.current.x
              const dy = t.clientY - touchStartRef.current.y
              touchStartRef.current = null
              if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                if (dx < 0) goNext()
                else goPrev()
              }
            }}
          >
            <div
              role="button"
              tabIndex={0}
              aria-label={
                flipped
                  ? 'Đang xem mặt sau, nhấn hoặc bấm Space để lật lại mặt trước'
                  : 'Đang xem mặt trước, nhấn hoặc bấm Space để lật xem đáp án'
              }
              onClick={handleToggleFlip}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleToggleFlip()
              }}
              className={cn('flashcard-inner cursor-pointer select-none', flipped && 'is-flipped')}
            >
              {/* FRONT FACE */}
              <Card className="flashcard-face flex flex-col justify-between p-6 sm:p-8 hover:border-[var(--brand-primary-tint)]">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setShowHint((h) => !h)
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                      showHint
                        ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]',
                    )}
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    {showHint ? 'Ẩn gợi ý' : 'Xem gợi ý'}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        speakEnglish(currentCard!.front)
                      }}
                      aria-label="Nghe phát âm tiếng Anh"
                      title="Nghe phát âm"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        toggleStar(currentCard!.id)
                      }}
                      aria-label="Đánh dấu sao thẻ này"
                      title="Gắn sao để ôn kỹ"
                      className={cn(
                        'inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors cursor-pointer',
                        starredIds[currentCard!.id]
                          ? 'border-[var(--status-warning)] bg-[var(--status-warning-bg)] text-[var(--status-warning)]'
                          : 'border-[var(--border-default)] text-[var(--text-muted)] hover:text-[var(--status-warning)]',
                      )}
                    >
                      <Star className={cn('h-4 w-4', starredIds[currentCard!.id] && 'fill-current')} />
                    </button>
                  </div>
                </div>

                <div className="my-auto py-4 sm:py-6 text-center space-y-4">
                  <p className="font-reading text-3xl sm:text-5xl font-bold tracking-tight text-[var(--text-primary)] break-words">
                    {frontText}
                  </p>
                  {showHint && (
                    <p className="mx-auto max-w-md rounded-2xl bg-[var(--brand-primary-soft)] px-4 py-2 text-xs font-medium text-[var(--brand-primary)]">
                      {hintText}
                    </p>
                  )}
                </div>

                <div className="text-center text-xs text-[var(--text-muted)]">
                  <span className="sm:hidden">Chạm vào thẻ để lật · Vuốt trái/phải để chuyển thẻ</span>
                  <span className="hidden sm:inline">
                    Nhấn vào thẻ hoặc phím <kbd className="rounded-md bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono-num">Space</kbd> để lật thẻ
                  </span>
                </div>
              </Card>

              {/* BACK FACE */}
              <Card className="flashcard-face flashcard-face-back flex flex-col justify-between border-[var(--brand-primary)] bg-gradient-to-br from-[var(--bg-surface)] to-[var(--brand-primary-soft)] p-6 sm:p-8">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="brand">
                    {swapSides ? 'Thuật ngữ tiếng Anh' : 'Nghĩa & Ví dụ'}
                  </Badge>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        speakEnglish(currentCard!.front)
                      }}
                      aria-label="Nghe phát âm tiếng Anh"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--brand-primary)] cursor-pointer"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        toggleStar(currentCard!.id)
                      }}
                      aria-label="Đánh dấu sao thẻ này"
                      className={cn(
                        'inline-flex h-9 w-9 items-center justify-center rounded-full border bg-[var(--bg-surface)] cursor-pointer',
                        starredIds[currentCard!.id]
                          ? 'border-[var(--status-warning)] text-[var(--status-warning)]'
                          : 'border-[var(--border-default)] text-[var(--text-muted)]',
                      )}
                    >
                      <Star className={cn('h-4 w-4', starredIds[currentCard!.id] && 'fill-current')} />
                    </button>
                  </div>
                </div>

                <div className="my-auto py-5 text-center space-y-4">
                  <p className="text-sm font-medium text-[var(--text-muted)]">{frontText}</p>
                  <p className="text-3xl sm:text-4xl font-bold text-[var(--brand-primary)]">
                    {backText}
                  </p>
                  {currentCard?.example && (
                    <p className="font-reading mx-auto max-w-lg rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-5 py-3 text-sm sm:text-base italic text-[var(--text-secondary)]">
                      “{currentCard.example}”
                    </p>
                  )}
                </div>

                <div className="text-center text-xs text-[var(--text-muted)]">
                  Chọn mức độ nhớ bên dưới (hoặc phím 1–4) để cập nhật lịch ôn SRS
                </div>
              </Card>
            </div>
          </div>

          {/* Quizlet Action Bar (SRS 4 levels OR Free Prev/Next navigation) */}
          {trackSrsMode && flipped ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {RATINGS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  disabled={rateMutation.isPending}
                  onClick={() => handleRate(r.id)}
                  className={cn(
                    'flex flex-col items-center justify-center rounded-2xl border px-3 py-3 transition-all hover:-translate-y-0.5 cursor-pointer disabled:opacity-50',
                    r.toneClass,
                  )}
                >
                  <span className="text-sm font-bold">
                    <span className="font-mono-num mr-1 opacity-70">[{r.key}]</span>
                    {r.label}
                  </span>
                  <span className="mt-0.5 text-xs opacity-85">Ôn sau {r.interval}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2 sm:gap-3">
              <Button
                variant="outline"
                size="lg"
                className="flex-1 sm:flex-none justify-center"
                disabled={index <= 0}
                onClick={goPrev}
                aria-label="Thẻ trước"
              >
                <ChevronLeft className="h-5 w-5" />
                Trước
              </Button>
              <Button
                size="lg"
                className="flex-[1.5] sm:flex-none sm:min-w-[168px] justify-center"
                onClick={handleToggleFlip}
              >
                {flipped ? 'Lật lại' : 'Lật xem đáp án'}
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="flex-1 sm:flex-none justify-center"
                onClick={goNext}
                aria-label="Thẻ tiếp theo"
              >
                Sau
                <ChevronRight className="h-5 w-5" />
              </Button>
            </div>
          )}

          {/* Quizlet Bottom Utility Strip */}
          <Card className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
            <label className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={trackSrsMode}
                onChange={(e) => setTrackSrsMode(e.target.checked)}
                className="h-4 w-4 accent-[var(--brand-primary)] cursor-pointer"
              />
              Theo dõi tiến độ SRS (4 mức nhớ)
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant={shuffledOrder ? 'secondary' : 'ghost'}
                onClick={handleShuffle}
              >
                <Shuffle className="h-3.5 w-3.5" />
                Trộn thẻ
              </Button>
              <Button
                size="sm"
                variant={swapSides ? 'secondary' : 'ghost'}
                onClick={() => {
                  setSwapSides((s) => !s)
                  setFlipped(false)
                }}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                {swapSides ? 'Việt → Anh' : 'Anh → Việt'}
              </Button>
              <Button
                size="sm"
                variant={!showTermsList ? 'secondary' : 'ghost'}
                onClick={() => setShowTermsList((v) => !v)}
                title="Ẩn hoặc hiện danh sách thuật ngữ bên dưới"
              >
                {showTermsList ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showTermsList ? 'Ẩn thuật ngữ' : 'Hiện thuật ngữ'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setFocusMode((m) => !m)}
                title="Mở rộng khung học thẻ"
              >
                {focusMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                {focusMode ? 'Thu gọn' : 'Tập trung'}
              </Button>
            </div>
          </Card>

          {lastScheduledText && (
            <p className="text-center text-xs text-[var(--text-muted)]">{lastScheduledText}</p>
          )}
        </div>
      )}
        </>
      )}

      {/* Quizlet-style "Terms in this set" List Below Deck (toggleable) */}
      {!focusMode && rawCards.length > 0 && (
        <section className="space-y-3 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Thuật ngữ trong học phần này ({rawCards.length})
              </h2>
              {showTermsList ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Bấm vào từ để nhảy thẳng tới thẻ đó
                </p>
              ) : studyMode !== 'flip' ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Tự động ẩn trong chế độ kiểm tra để tránh lộ đáp án
                </p>
              ) : null}
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowTermsList((v) => !v)}
            >
              {showTermsList ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showTermsList ? 'Ẩn danh sách' : 'Hiện danh sách'}
            </Button>
          </div>

          {showTermsList && (
            <div className="space-y-2.5">
              {rawCards.map((card, i) => {
                const isCurrent = currentCard?.id === card.id
                const rated = ratedMap[card.id]
                return (
                  <Card
                    key={card.id}
                    interactive
                    onClick={() => {
                      const targetIdx = studyCards.findIndex((c) => c.id === card.id)
                      if (targetIdx >= 0) {
                        setIndex(targetIdx)
                        setFlipped(false)
                        setShowHint(false)
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }
                    }}
                    className={cn(
                      'flex flex-col gap-3 p-4 sm:flex-row sm:items-center cursor-pointer',
                      isCurrent && 'border-[var(--brand-primary)] ring-1 ring-[var(--brand-primary)]',
                    )}
                  >
                    <div className="flex items-center gap-3 sm:w-1/3 sm:border-r sm:border-[var(--border-default)] sm:pr-4">
                      <span className="font-mono-num text-xs font-semibold text-[var(--text-muted)]">
                        {i + 1}
                      </span>
                      <span className="font-reading text-base font-bold text-[var(--text-primary)]">
                        {card.front}
                      </span>
                    </div>

                    <div className="flex-1 space-y-0.5">
                      <p className="text-sm font-semibold text-[var(--brand-primary)]">{card.back}</p>
                      {card.example && (
                        <p className="text-xs italic text-[var(--text-secondary)]">“{card.example}”</p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {rated && (
                        <Badge tone={rated === 'again' ? 'danger' : rated === 'hard' ? 'warning' : 'success'}>
                          {rated === 'again' ? 'Quên' : rated === 'hard' ? 'Khó' : rated === 'good' ? 'Tốt' : 'Dễ'}
                        </Badge>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          speakEnglish(card.front)
                        }}
                        aria-label={`Nghe ${card.front}`}
                        className="rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--brand-primary)] cursor-pointer"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleStar(card.id)
                        }}
                        aria-label={`Gắn sao ${card.front}`}
                        className={cn(
                          'rounded-full p-2 cursor-pointer',
                          starredIds[card.id]
                            ? 'text-[var(--status-warning)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--status-warning)]',
                        )}
                      >
                        <Star className={cn('h-4 w-4', starredIds[card.id] && 'fill-current')} />
                      </button>
                    </div>
                  </Card>
                )
              })}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
