import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  RotateCcw,
  Volume2,
  XCircle,
} from 'lucide-react'
import type { Card as FlashCard, CardOutcome, ReviewInput } from '@/api/types'
import { Badge, Button, Card, ProgressBar } from '@/components/ui/Primitives'
import { cn } from '@/lib/cn'

export interface DeckRoundStatus {
  activityId: string
  completed: boolean
  lastDeckScorePercent: number | null
  minScorePercent?: number
}

const FALLBACK_DISTRACTORS: Array<{ front: string; back: string }> = [
  { front: 'invoice', back: 'hóa đơn thanh toán' },
  { front: 'supervisor', back: 'người giám sát' },
  { front: 'conference', back: 'hội nghị' },
  { front: 'shipment', back: 'lô hàng vận chuyển' },
  { front: 'budget', back: 'ngân sách dự toán' },
  { front: 'proposal', back: 'bản đề xuất' },
]

function speakEnglish(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  u.rate = 0.92
  window.speechSynthesis.speak(u)
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function maskWordInExample(example: string, word: string): { masked: string; hasMatch: boolean } {
  const cleanWord = word.trim()
  if (!cleanWord) return { masked: example, hasMatch: false }
  const re = new RegExp(`\\b${escapeRegExp(cleanWord)}\\w*`, 'i')
  if (!re.test(example)) return { masked: example, hasMatch: false }
  return {
    masked: example.replace(re, '________'),
    hasMatch: true,
  }
}

/** QUIZLET MULTIPLE CHOICE MODE */
export function FlashcardMultipleChoiceMode({
  cards,
  swapSides,
  srsEnabled,
  isPartialSubset,
  roundStatuses,
  onRateCard,
  onRecordOutcome,
  onResetRound,
}: {
  cards: FlashCard[]
  swapSides: boolean
  srsEnabled: boolean
  isPartialSubset: boolean
  roundStatuses?: DeckRoundStatus[]
  onRateCard: (cardId: string, rating: ReviewInput['rating']) => void
  onRecordOutcome: (cardId: string, outcome: CardOutcome, mode: 'mc' | 'write', direction: 'frontToBack' | 'backToFront') => void
  onResetRound: () => void
}) {
  const [queue, setQueue] = useState<FlashCard[]>(cards)
  const [isWrongRetryRound, setIsWrongRetryRound] = useState(false)
  const [idx, setIdx] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [correctCount, setCorrectCount] = useState(0)
  const [wrongCards, setWrongCards] = useState<FlashCard[]>([])

  useEffect(() => {
    setQueue(cards)
    setIsWrongRetryRound(false)
    setIdx(0)
    setPicked(null)
    setCorrectCount(0)
    setWrongCards([])
  }, [cards, swapSides])

  const finished = queue.length > 0 && idx >= queue.length
  const current = !finished ? queue[idx] : undefined
  const direction: 'frontToBack' | 'backToFront' = swapSides ? 'backToFront' : 'frontToBack'

  const options = useMemo(() => {
    if (!current) return []
    const correctVal = swapSides ? current.front : current.back
    const pool = [
      ...cards.filter((c) => c.id !== current.id).map((c) => (swapSides ? c.front : c.back)),
      ...FALLBACK_DISTRACTORS.map((d) => (swapSides ? d.front : d.back)),
    ].filter((val) => val.toLowerCase() !== correctVal.toLowerCase())

    const uniqueDistractors = Array.from(new Set(pool)).slice(0, 3)
    const all = [correctVal, ...uniqueDistractors]
    // Deterministic shuffle per card + index so options don't jump on re-render
    const seed = current.id.charCodeAt(current.id.length - 1) + idx
    return all
      .map((text, i) => ({ text, sortKey: ((i + 1) * 31 + seed * 17) % 97 }))
      .sort((a, b) => a.sortKey - b.sortKey)
      .map((x) => x.text)
  }, [current, cards, swapSides, idx])

  const correctAnswer = current ? (swapSides ? current.front : current.back) : ''

  const handleChoose = (optText: string) => {
    if (!current || picked !== null) return
    setPicked(optText)
    const isCorrect = optText === correctAnswer
    if (isCorrect) {
      setCorrectCount((c) => c + 1)
      if (srsEnabled) onRateCard(current.id, 'good')
    } else {
      setWrongCards((prev) => (prev.some((w) => w.id === current.id) ? prev : [...prev, current]))
      if (srsEnabled) onRateCard(current.id, 'again')
    }
    if (!isWrongRetryRound && !isPartialSubset) {
      onRecordOutcome(current.id, { cardId: current.id, response: optText }, 'mc', direction)
    }
  }

  const handleNext = () => {
    setPicked(null)
    setIdx((i) => i + 1)
  }

  // Keyboard shortcuts: 1-4 choose option, Enter/Space move next
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (finished || !current) return
      if (picked === null) {
        const num = Number(e.key)
        if (num >= 1 && num <= options.length) {
          e.preventDefault()
          handleChoose(options[num - 1])
        }
      } else if (e.key === 'Enter' || e.code === 'Space') {
        e.preventDefault()
        handleNext()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked, options, finished, current])

  if (finished) {
    const pct = Math.round((correctCount / Math.max(1, queue.length)) * 100)
    return (
      <Card className="p-8 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--status-success-bg)] text-[var(--status-success)]">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-bold text-[var(--text-primary)]">
          Hoàn thành vòng Trắc nghiệm!
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Trả lời đúng <strong className="font-mono-num text-[var(--status-success)]">{correctCount}/{queue.length}</strong> câu ({pct}%).{' '}
          {srsEnabled ? 'Kết quả đã được cập nhật vào lịch ôn SRS.' : 'Đang tắt SRS (không cập nhật lịch ôn).'}
        </p>
        {roundStatuses && roundStatuses.length > 0 && !isWrongRetryRound && !isPartialSubset && (
          <div className="mx-auto max-w-md space-y-1.5 text-xs">
            {roundStatuses.map((st) => (
              <div
                key={st.activityId}
                className={cn(
                  'rounded-lg border px-3 py-2 font-medium',
                  st.completed
                    ? 'border-[var(--status-success)]/40 bg-[var(--status-success-bg)] text-[var(--status-success)]'
                    : 'border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] text-[var(--status-warning)]',
                )}
              >
                {st.completed
                  ? `Đã đạt hoàn thành bộ thẻ${st.lastDeckScorePercent !== null ? ` (${st.lastDeckScorePercent}%)` : ''}`
                  : `Chưa đạt ngưỡng hoàn thành (${st.lastDeckScorePercent ?? pct}%${st.minScorePercent != null ? ` / yêu cầu ${st.minScorePercent}%` : ''})`}
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-2.5 pt-2">
          {wrongCards.length > 0 && (
            <Button
              onClick={() => {
                setQueue(wrongCards)
                setIsWrongRetryRound(true)
                setWrongCards([])
                setCorrectCount(0)
                setIdx(0)
                setPicked(null)
              }}
            >
              Ôn lại {wrongCards.length} câu làm sai
            </Button>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              onResetRound()
              setQueue(cards)
              setIsWrongRetryRound(false)
              setWrongCards([])
              setCorrectCount(0)
              setIdx(0)
              setPicked(null)
            }}
          >
            <RotateCcw className="h-4 w-4" />
            Làm lại cả bộ
          </Button>
        </div>
      </Card>
    )
  }

  if (!current) return null
  const pct = Math.round((idx / Math.max(1, queue.length)) * 100)

  return (
    <div className="space-y-4">
      <ProgressBar
        percent={pct}
        label={
          <>
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Câu {idx + 1} / {queue.length} · Phím 1–4 chọn nhanh
            </span>
            <span className="font-mono-num text-xs font-semibold text-[var(--status-success)]">
              Đúng: {correctCount}
            </span>
          </>
        }
      />

      <Card className="p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <Badge tone="brand">
              {swapSides ? 'Chọn từ tiếng Anh tương ứng' : 'Chọn nghĩa tiếng Việt đúng'}
            </Badge>
            <p className="font-reading mt-4 text-3xl font-bold text-[var(--text-primary)]">
              {swapSides ? current.back : current.front}
            </p>
            {!swapSides && current.example && picked !== null && (
              <p className="mt-2 text-sm italic text-[var(--text-secondary)]">
                “{current.example}”
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => speakEnglish(current.front)}
            aria-label="Nghe phát âm tiếng Anh"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
          >
            <Volume2 className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {options.map((opt, i) => {
            const isCorrect = opt === correctAnswer
            const isPicked = opt === picked
            return (
              <button
                key={opt}
                type="button"
                disabled={picked !== null}
                onClick={() => handleChoose(opt)}
                className={cn(
                  'flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left text-sm font-medium transition-all cursor-pointer disabled:cursor-default',
                  picked === null
                    ? 'border-[var(--border-default)] bg-[var(--bg-canvas)]/70 text-[var(--text-primary)] hover:border-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)]'
                    : isCorrect
                      ? 'border-[var(--status-success)] bg-[var(--status-success-bg)] text-[var(--text-primary)] font-bold'
                      : isPicked
                        ? 'border-[var(--status-danger)] bg-[var(--status-danger-bg)] text-[var(--text-primary)]'
                        : 'border-[var(--border-default)] bg-[var(--bg-canvas)]/40 text-[var(--text-muted)] opacity-70',
                )}
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono-num flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-bold text-[var(--text-secondary)]">
                    {i + 1}
                  </span>
                  <span>{opt}</span>
                </div>
                {picked !== null && isCorrect && (
                  <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[var(--status-success)]" />
                )}
                {picked !== null && isPicked && !isCorrect && (
                  <XCircle className="h-4.5 w-4.5 shrink-0 text-[var(--status-danger)]" />
                )}
              </button>
            )
          })}
        </div>

        {picked !== null && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] pt-4">
            <span
              className={cn(
                'text-sm font-semibold',
                picked === correctAnswer ? 'text-[var(--status-success)]' : 'text-[var(--status-danger)]',
              )}
            >
              {picked === correctAnswer
                ? 'Chính xác! Đã ghi nhận mức Tốt (SRS).'
                : `Chưa đúng — đáp án đúng là "${correctAnswer}".`}
            </span>
            <Button onClick={handleNext}>
              Câu tiếp theo (Enter)
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </Card>
    </div>
  )
}

/** QUIZLET WRITE & FILL-IN-THE-BLANK MODE */
export function FlashcardWriteMode({
  cards,
  srsEnabled,
  isPartialSubset,
  roundStatuses,
  onRateCard,
  onRecordOutcome,
  onResetRound,
}: {
  cards: FlashCard[]
  srsEnabled: boolean
  isPartialSubset: boolean
  roundStatuses?: DeckRoundStatus[]
  onRateCard: (cardId: string, rating: ReviewInput['rating']) => void
  onRecordOutcome: (cardId: string, outcome: CardOutcome, mode: 'mc' | 'write', direction: 'frontToBack' | 'backToFront') => void
  onResetRound: () => void
}) {
  const [subMode, setSubMode] = useState<'meaning' | 'blank'>('meaning')
  const [queue, setQueue] = useState<FlashCard[]>(cards)
  const [isWrongRetryRound, setIsWrongRetryRound] = useState(false)
  const [idx, setIdx] = useState(0)
  const [answer, setAnswer] = useState('')
  const [hintLevel, setHintLevel] = useState(0)
  const [status, setStatus] = useState<'answering' | 'correct' | 'wrong'>('answering')
  const [retypeInput, setRetypeInput] = useState('')
  const [correctCount, setCorrectCount] = useState(0)
  const [wrongCards, setWrongCards] = useState<FlashCard[]>([])

  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    setQueue(cards)
    setIsWrongRetryRound(false)
    setIdx(0)
    setAnswer('')
    setHintLevel(0)
    setStatus('answering')
    setRetypeInput('')
    setCorrectCount(0)
    setWrongCards([])
  }, [cards])

  const finished = queue.length > 0 && idx >= queue.length
  const current = !finished ? queue[idx] : undefined

  useEffect(() => {
    if (status === 'answering') {
      inputRef.current?.focus()
    }
  }, [idx, status, subMode])

  const blankInfo = useMemo(() => {
    if (!current?.example) return { masked: '', hasMatch: false }
    return maskWordInExample(current.example, current.front)
  }, [current])

  const advance = () => {
    setAnswer('')
    setHintLevel(0)
    setStatus('answering')
    setRetypeInput('')
    setIdx((i) => i + 1)
  }

  const handleCheck = (e: React.FormEvent) => {
    e.preventDefault()
    if (!current) return
    const rawUser = answer.trim()
    const normalizedUser = rawUser.normalize('NFC').replace(/\s+/g, ' ').toLowerCase()
    const normalizedTarget = current.front.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()

    if (!normalizedUser) return
    if (normalizedUser === normalizedTarget) {
      setStatus('correct')
      setCorrectCount((c) => c + 1)
      if (srsEnabled) onRateCard(current.id, hintLevel > 0 ? 'hard' : 'good')
    } else {
      setStatus('wrong')
      setWrongCards((prev) => (prev.some((w) => w.id === current.id) ? prev : [...prev, current]))
      if (srsEnabled) onRateCard(current.id, 'again')
    }
    if (!isWrongRetryRound && !isPartialSubset) {
      onRecordOutcome(current.id, { cardId: current.id, response: rawUser }, 'write', 'backToFront')
    }
  }

  const handleOverrideCorrect = () => {
    if (!current) return
    setCorrectCount((c) => c + 1)
    setWrongCards((prev) => prev.filter((w) => w.id !== current.id))
    if (srsEnabled) onRateCard(current.id, 'good')
    if (!isWrongRetryRound && !isPartialSubset) {
      onRecordOutcome(current.id, { cardId: current.id, response: current.front }, 'write', 'backToFront')
    }
    advance()
  }

  if (finished) {
    const pct = Math.round((correctCount / Math.max(1, queue.length)) * 100)
    return (
      <Card className="p-8 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--status-success-bg)] text-[var(--status-success)]">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-bold text-[var(--text-primary)]">
          Hoàn thành phiên luyện Gõ chữ!
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Gõ chính xác <strong className="font-mono-num text-[var(--status-success)]">{correctCount}/{queue.length}</strong> từ ({pct}%).{' '}
          {srsEnabled ? 'Đã cập nhật lịch ôn SRS.' : 'Đang tắt SRS (không gọi rateCard).'}
        </p>
        {roundStatuses && roundStatuses.length > 0 && !isWrongRetryRound && !isPartialSubset && (
          <div className="mx-auto max-w-md space-y-1.5 text-xs">
            {roundStatuses.map((st) => (
              <div
                key={st.activityId}
                className={cn(
                  'rounded-lg border px-3 py-2 font-medium',
                  st.completed
                    ? 'border-[var(--status-success)]/40 bg-[var(--status-success-bg)] text-[var(--status-success)]'
                    : 'border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] text-[var(--status-warning)]',
                )}
              >
                {st.completed
                  ? `Đã đạt hoàn thành bộ thẻ${st.lastDeckScorePercent !== null ? ` (${st.lastDeckScorePercent}%)` : ''}`
                  : `Chưa đạt ngưỡng hoàn thành (${st.lastDeckScorePercent ?? pct}%${st.minScorePercent != null ? ` / yêu cầu ${st.minScorePercent}%` : ''})`}
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-2.5 pt-2">
          {wrongCards.length > 0 && (
            <Button
              onClick={() => {
                setQueue(wrongCards)
                setIsWrongRetryRound(true)
                setWrongCards([])
                setCorrectCount(0)
                setIdx(0)
                setStatus('answering')
              }}
            >
              Gõ lại {wrongCards.length} từ sai
            </Button>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              onResetRound()
              setQueue(cards)
              setIsWrongRetryRound(false)
              setWrongCards([])
              setCorrectCount(0)
              setIdx(0)
              setStatus('answering')
            }}
          >
            <RotateCcw className="h-4 w-4" />
            Luyện lại cả bộ
          </Button>
        </div>
      </Card>
    )
  }

  if (!current) return null

  const pct = Math.round((idx / Math.max(1, queue.length)) * 100)
  const revealedPrefix = current.front.slice(0, Math.min(hintLevel, current.front.length))
  const maskedTail = '_ '.repeat(Math.max(0, current.front.length - revealedPrefix.length)).trim()
  const useBlankView = subMode === 'blank' && blankInfo.hasMatch

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] p-1">
          <button
            type="button"
            onClick={() => setSubMode('meaning')}
            className={cn(
              'rounded-full px-3.5 py-1 text-xs font-semibold cursor-pointer transition-colors',
              subMode === 'meaning'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'text-[var(--text-secondary)]',
            )}
          >
            Nhìn nghĩa gõ từ
          </button>
          <button
            type="button"
            onClick={() => setSubMode('blank')}
            className={cn(
              'rounded-full px-3.5 py-1 text-xs font-semibold cursor-pointer transition-colors',
              subMode === 'blank'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'text-[var(--text-secondary)]',
            )}
          >
            Điền vào chỗ trống (câu ví dụ)
          </button>
        </div>

        <span className="font-mono-num text-xs font-semibold text-[var(--text-secondary)]">
          Từ {idx + 1} / {queue.length} · Đúng: {correctCount}
        </span>
      </div>

      <ProgressBar percent={pct} />

      <Card className="p-6 sm:p-8 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2.5 flex-1">
            <Badge tone="brand">
              {useBlankView ? 'Điền từ tiếng Anh vào chỗ trống' : 'Nhìn nghĩa tiếng Việt & gõ từ tiếng Anh'}
            </Badge>

            {useBlankView ? (
              <>
                <p className="font-reading text-2xl font-bold leading-snug text-[var(--text-primary)]">
                  “{blankInfo.masked}”
                </p>
                <p className="text-sm text-[var(--brand-primary)] font-semibold">
                  Nghĩa gợi ý: {current.back}
                </p>
              </>
            ) : (
              <>
                <p className="text-3xl font-bold text-[var(--text-primary)]">{current.back}</p>
                {subMode === 'blank' && !blankInfo.hasMatch && (
                  <p className="text-xs text-[var(--text-muted)]">
                    Thẻ này chưa có câu ví dụ khớp từ khóa — tự chuyển sang chế độ nhìn nghĩa gõ từ.
                  </p>
                )}
              </>
            )}

            {hintLevel > 0 && status === 'answering' && (
              <p className="font-mono-num inline-block rounded-xl bg-[var(--brand-primary-soft)] px-3.5 py-1.5 text-sm font-bold tracking-wider text-[var(--brand-primary)]">
                Gợi ý: {revealedPrefix} {maskedTail} ({current.front.length} chữ cái)
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => speakEnglish(current.front)}
              aria-label="Nghe phát âm để gợi ý"
              title="Nghe phát âm"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
            >
              <Volume2 className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {status === 'answering' && (
          <form onSubmit={handleCheck} className="space-y-3">
            <input
              ref={inputRef}
              type="text"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Gõ từ tiếng Anh tại đây rồi bấm Enter..."
              autoComplete="off"
              spellCheck={false}
              className="font-reading h-12 w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 text-base font-semibold text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setHintLevel((h) => Math.min(current.front.length - 1, h + 1))}
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  Gợi ý chữ cái
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setStatus('wrong')
                    setWrongCards((prev) =>
                      prev.some((w) => w.id === current.id) ? prev : [...prev, current],
                    )
                    if (srsEnabled) onRateCard(current.id, 'again')
                    if (!isWrongRetryRound && !isPartialSubset) {
                      onRecordOutcome(
                        current.id,
                        { cardId: current.id, response: '(không biết)' },
                        'write',
                        'backToFront',
                      )
                    }
                  }}
                >
                  Không biết
                </Button>
              </div>

              <Button type="submit" disabled={!answer.trim()}>
                Kiểm tra (Enter)
              </Button>
            </div>
          </form>
        )}

        {status === 'correct' && (
          <div className="rounded-2xl border border-[var(--status-success)] bg-[var(--status-success-bg)]/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--status-success)]">
                <CheckCircle2 className="h-5 w-5" />
                Chính xác! “{current.front}” — {current.back}
              </span>
              <Button size="sm" onClick={advance}>
                Từ tiếp theo
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
            {current.example && (
              <p className="text-xs italic text-[var(--text-secondary)]">“{current.example}”</p>
            )}
          </div>
        )}

        {status === 'wrong' && (
          <div className="rounded-2xl border border-[var(--status-danger)] bg-[var(--status-danger-bg)]/50 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--status-danger)]">
                <XCircle className="h-5 w-5" />
                Chưa khớp — Đáp án đúng: <span className="font-mono-num underline">{current.front}</span>
              </span>
              <button
                type="button"
                onClick={handleOverrideCorrect}
                className="text-xs font-semibold text-[var(--brand-primary)] hover:underline cursor-pointer"
              >
                Gõ nhầm — tính đúng
              </button>
            </div>

            {answer && (
              <p className="text-xs text-[var(--text-secondary)]">
                Bạn đã nhập: <span className="line-through">{answer}</span>
              </p>
            )}

            {/* Quizlet-style retype to remember */}
            <form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault()
                if (retypeInput.trim().toLowerCase() === current.front.trim().toLowerCase()) {
                  advance()
                }
              }}
            >
              <input
                type="text"
                autoFocus
                value={retypeInput}
                onChange={(e) => setRetypeInput(e.target.value)}
                placeholder={`Gõ lại "${current.front}" để ghi nhớ và tiếp tục...`}
                className="h-10 flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium"
              />
              <Button
                type="submit"
                size="sm"
                disabled={retypeInput.trim().toLowerCase() !== current.front.trim().toLowerCase()}
              >
                Tiếp tục
              </Button>
              <Button size="sm" variant="outline" onClick={advance}>
                Bỏ qua
              </Button>
            </form>
          </div>
        )}
      </Card>
    </div>
  )
}

