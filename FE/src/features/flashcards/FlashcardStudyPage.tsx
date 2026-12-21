import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  CheckCircle2,
  Keyboard,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react'
import { learningService } from '@/api/service'
import type { ReviewInput } from '@/api/types'
import { Badge, Button, Card, ProgressBar } from '@/components/ui/Primitives'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/feedback/StateViews'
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
    toneClass: 'border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)] text-[var(--status-danger)]',
  },
  {
    id: 'hard',
    key: '2',
    label: 'Khó',
    interval: '12 giờ',
    toneClass: 'border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] text-[var(--status-warning)]',
  },
  {
    id: 'good',
    key: '3',
    label: 'Tốt',
    interval: '3 ngày',
    toneClass: 'border-[var(--brand-primary)]/40 bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]',
  },
  {
    id: 'easy',
    key: '4',
    label: 'Dễ',
    interval: '7 ngày',
    toneClass: 'border-[var(--status-success)]/40 bg-[var(--status-success-bg)] text-[var(--status-success)]',
  },
]

function speakWord(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  u.rate = 0.92
  window.speechSynthesis.speak(u)
}

export function FlashcardStudyPage() {
  const { activityId = '' } = useParams()
  const isPersonal = activityId === 'personal'
  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [completedCount, setCompletedCount] = useState(0)
  const [lastScheduledText, setLastScheduledText] = useState<string | null>(null)

  const cardsQuery = useQuery({
    queryKey: ['flashcards', activityId],
    queryFn: () =>
      isPersonal ? learningService.personalCards() : learningService.listCards(activityId),
    enabled: Boolean(activityId),
  })

  const cards = cardsQuery.data ?? []
  const currentCard = cards[index]
  const finished = cards.length > 0 && index >= cards.length

  const rateMutation = useMutation({
    mutationFn: ({ cardId, rating }: { cardId: string; rating: ReviewInput['rating'] }) =>
      learningService.rateCard(cardId, { rating }),
    onSuccess: (review) => {
      const nextDate = new Date(review.dueAt).toLocaleString('vi-VN')
      setLastScheduledText(`Đã lên lịch ôn lại thẻ "${review.title}" vào ${nextDate}`)
      setCompletedCount((c) => c + 1)
      setFlipped(false)
      setIndex((i) => i + 1)
      void queryClient.invalidateQueries({ queryKey: ['reviews'] })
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
      if (!currentCard || rateMutation.isPending) return
      rateMutation.mutate({ cardId: currentCard.id, rating })
    },
    [currentCard, rateMutation],
  )

  // Keyboard shortcuts: Space to flip, 1-4 to rate when flipped
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.code === 'Space') {
        e.preventDefault()
        if (!finished && currentCard) setFlipped((f) => !f)
      } else if (flipped && !finished) {
        if (e.key === '1') handleRate('again')
        if (e.key === '2') handleRate('hard')
        if (e.key === '3') handleRate('good')
        if (e.key === '4') handleRate('easy')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [flipped, finished, currentCard, handleRate])

  if (cardsQuery.isLoading) return <PageSkeleton cards={1} />
  if (cardsQuery.isError) {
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

  const remaining = Math.max(0, cards.length - index)
  const percent = cards.length === 0 ? 100 : Math.round((completedCount / cards.length) * 100)

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/flashcards"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay về Flashcard
        </Link>
        <div className="flex items-center gap-2">
          <Badge tone="neutral">
            <Keyboard className="h-3.5 w-3.5" />
            Phím Space lật thẻ · 1–4 đánh giá
          </Badge>
          <Badge tone="brand" className="font-mono-num">
            Còn lại: {remaining}/{cards.length}
          </Badge>
        </div>
      </div>

      <ProgressBar
        percent={percent}
        label={
          <>
            <span className="font-medium text-[var(--text-secondary)]">
              {isPersonal ? 'Sổ từ vựng cá nhân' : 'Bộ thẻ Flashcard'}
            </span>
            <span className="font-mono-num font-semibold text-[var(--text-primary)]">
              {completedCount}/{cards.length} thẻ đã ôn ({percent}%)
            </span>
          </>
        }
      />

      {cards.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6 text-[var(--brand-primary)]" />}
          title="Đã ôn xong — chưa có thẻ nào trong bộ này"
          description="Bạn có thể thêm từ mới vào sổ từ cá nhân hoặc chọn bộ thẻ khác."
          action={
            <Link to="/flashcards">
              <Button>Về trang Flashcard</Button>
            </Link>
          }
        />
      ) : finished ? (
        <Card className="p-10 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--status-success-bg)] text-[var(--status-success)]">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-bold text-[var(--text-primary)]">
            Hoàn thành phiên ôn tập!
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Bạn đã ôn hết {cards.length} thẻ từ vựng và cập nhật lịch ôn cách quãng SRS.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <Button
              variant="secondary"
              onClick={() => {
                setIndex(0)
                setCompletedCount(0)
                setFlipped(false)
              }}
            >
              <RotateCcw className="h-4 w-4" />
              Ôn lại từ đầu
            </Button>
            <Link to="/flashcards">
              <Button>Quay về trang Flashcard</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-5">
          {/* Interactive Flip Card (Quizlet-inspired) */}
          <Card
            role="button"
            tabIndex={0}
            aria-label={flipped ? 'Đang xem mặt sau, nhấn để lật lại mặt trước' : 'Đang xem mặt trước, nhấn hoặc bấm Space để lật xem nghĩa'}
            onClick={() => setFlipped((f) => !f)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') setFlipped((f) => !f)
            }}
            className={cn(
              'relative flex min-h-[300px] flex-col items-center justify-center p-8 text-center cursor-pointer select-none transition-all duration-300',
              flipped
                ? 'border-[var(--brand-primary)] bg-gradient-to-br from-[var(--bg-surface)] to-[var(--brand-primary-soft)]'
                : 'hover:border-[var(--brand-primary-tint)]',
            )}
          >
            <div className="absolute left-5 top-5 flex items-center gap-2">
              <Badge tone={flipped ? 'brand' : 'neutral'}>
                {flipped ? 'Mặt sau · Nghĩa & Ví dụ' : 'Mặt trước · Từ vựng'}
              </Badge>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                speakWord(currentCard.front)
              }}
              aria-label="Nghe phát âm tiếng Anh"
              title="Nghe phát âm"
              className="absolute right-5 top-5 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
            >
              <Volume2 className="h-4.5 w-4.5" />
            </button>

            {!flipped ? (
              <div className="space-y-3">
                <p className="font-reading text-4xl font-bold tracking-tight text-[var(--text-primary)]">
                  {currentCard.front}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Bấm vào thẻ hoặc nhấn phím <kbd className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono-num">Space</kbd> để lật xem nghĩa
                </p>
              </div>
            ) : (
              <div className="space-y-4 max-w-xl">
                <p className="text-sm font-medium text-[var(--text-muted)]">
                  {currentCard.front}
                </p>
                <p className="text-3xl font-bold text-[var(--brand-primary)]">
                  {currentCard.back}
                </p>
                {currentCard.example && (
                  <p className="font-reading rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-5 py-3 text-base italic text-[var(--text-secondary)]">
                    “{currentCard.example}”
                  </p>
                )}
              </div>
            )}
          </Card>

          {/* 4-Level SRS Rating Controls */}
          <div className="space-y-2">
            {!flipped ? (
              <Button size="lg" className="w-full justify-center" onClick={() => setFlipped(true)}>
                Lật thẻ xem đáp án (Space)
              </Button>
            ) : (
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
                    <span className="mt-0.5 text-xs opacity-85">Ôn lại sau {r.interval}</span>
                  </button>
                ))}
              </div>
            )}

            {lastScheduledText && (
              <p className="text-center text-xs text-[var(--text-muted)] pt-1">
                {lastScheduledText}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
