import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  BookMarked,
  CalendarClock,
  Check,
  Edit3,
  Layers,
  Plus,
  Trash2,
  Volume2,
  X,
} from 'lucide-react'
import { learningService } from '@/api/service'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'

interface DeckActivityItem {
  courseId: string
  courseTitle: string
  lessonId: string
  activityId: string
  title: string
  cardCount: number
}

async function discoverDecks(): Promise<DeckActivityItem[]> {
  const courses = await learningService.listCourses({ tab: 'all' })
  const found: DeckActivityItem[] = []
  for (const course of courses) {
    try {
      const outline = await learningService.getOutline(course.id)
      for (const ch of outline.chapters) {
        for (const ls of ch.lessons) {
          const lesson = await learningService.getLesson(ls.id)
          for (const act of lesson.activities) {
            if (act.type === 'ACT08') {
              const cards = await learningService.listCards(act.id)
              found.push({
                courseId: course.id,
                courseTitle: course.title,
                lessonId: lesson.id,
                activityId: act.id,
                title: act.title,
                cardCount: cards.length,
              })
            }
          }
        }
      }
    } catch {
      // skip
    }
  }
  return found
}

function speakEnglish(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const utter = new SpeechSynthesisUtterance(text)
  utter.lang = 'en-US'
  utter.rate = 0.95
  window.speechSynthesis.speak(utter)
}

export function FlashcardHubPage() {
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [example, setExample] = useState('')
  const [courseId, setCourseId] = useState('00000000-0000-4000-8000-000000000600')
  const [editingCardId, setEditingCardId] = useState<string | null>(null)
  const [editFront, setEditFront] = useState('')
  const [editBack, setEditBack] = useState('')
  const [editExample, setEditExample] = useState('')
  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const coursesQuery = useQuery({
    queryKey: ['courses', { tab: 'all' }],
    queryFn: () => learningService.listCourses({ tab: 'all' }),
  })

  const decksQuery = useQuery({
    queryKey: ['flashcard-decks'],
    queryFn: discoverDecks,
  })

  const personalQuery = useQuery({
    queryKey: ['personal-cards'],
    queryFn: () => learningService.personalCards(),
  })

  const reviewsQuery = useQuery({
    queryKey: ['reviews'],
    queryFn: () => learningService.listReviews(),
  })

  const addCardMutation = useMutation({
    mutationFn: () =>
      learningService.addCard({
        front,
        back,
        example: example.trim() || undefined,
        courseId,
      }),
    onSuccess: () => {
      setFront('')
      setBack('')
      setExample('')
      void queryClient.invalidateQueries({ queryKey: ['personal-cards'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      pushToast({ tone: 'success', title: 'Đã thêm từ vào sổ cá nhân' })
    },
  })

  const editCardMutation = useMutation({
    mutationFn: (id: string) =>
      learningService.editCard(id, {
        front: editFront.trim(),
        back: editBack.trim(),
        example: editExample.trim() || undefined,
      }),
    onSuccess: () => {
      setEditingCardId(null)
      void queryClient.invalidateQueries({ queryKey: ['personal-cards'] })
      pushToast({ tone: 'success', title: 'Đã cập nhật thẻ từ cá nhân' })
    },
  })

  const deleteCardMutation = useMutation({
    mutationFn: (id: string) => learningService.deleteCard(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['personal-cards'] })
    },
  })

  const rescheduleMutation = useMutation({
    mutationFn: ({ id, days }: { id: string; days: number }) =>
      learningService.rescheduleReview(id, {
        dueAt: new Date(Date.now() + days * 86_400_000).toISOString(),
      }),
    onSuccess: (_, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['reviews'] })
      pushToast({ tone: 'success', title: `Đã dời lịch ôn thêm ${vars.days} ngày` })
    },
  })

  if (decksQuery.isLoading || personalQuery.isLoading || reviewsQuery.isLoading) {
    return <PageSkeleton cards={3} />
  }

  if (decksQuery.isError || personalQuery.isError) {
    const err = decksQuery.error ?? personalQuery.error
    return (
      <ErrorState
        message={err instanceof Error ? err.message : 'Không thể tải dữ liệu Flashcard.'}
        onRetry={() => {
          void decksQuery.refetch()
          void personalQuery.refetch()
        }}
      />
    )
  }

  const decks = decksQuery.data ?? []
  const personal = personalQuery.data ?? []
  const cardReviews = (reviewsQuery.data ?? []).filter((r) => r.kind === 'card')

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Flashcard & Ôn từ vựng cách quãng
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Lật thẻ bằng phím Space, tự đánh giá 4 mức độ nhớ và quản lý sổ từ vựng cá nhân.
          </p>
        </div>
        {personal.length > 0 && (
          <Link to="/flashcards/personal">
            <Button variant="secondary">
              <BookMarked className="h-4 w-4" />
              Ôn sổ từ cá nhân ({personal.length})
            </Button>
          </Link>
        )}
      </div>

      {/* Course Decks */}
      <section className="space-y-3.5">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-[var(--brand-primary)]" />
          <h2 className="text-lg font-bold text-[var(--text-primary)]">
            Bộ thẻ từ vựng ({decks.length})
          </h2>
        </div>

        {decks.length === 0 ? (
          <EmptyState
            title="Chưa có bộ thẻ nào"
            description="Bộ thẻ từ vựng trong các khóa học của bạn sẽ hiển thị tại đây."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {decks.map((deck) => (
              <Card
                key={deck.activityId}
                interactive
                className="overflow-hidden flex flex-col justify-between"
              >
                <div
                  className="p-5 text-white"
                  style={{
                    background: 'linear-gradient(135deg, #98a9fc 0%, #c084f5 50%, #f08cb8 100%)',
                  }}
                >
                  <span className="inline-block rounded-full bg-black/20 px-2.5 py-0.5 text-[11px] font-medium">
                    {deck.courseTitle}
                  </span>
                  <h3 className="mt-3 text-lg font-bold">{deck.title}</h3>
                  <p className="mt-1 font-mono-num text-xs text-white/90">
                    {deck.cardCount} thẻ từ vựng
                  </p>
                </div>
                <div className="p-4 flex items-center justify-between gap-2">
                  <Link
                    to={`/lessons/${deck.lessonId}`}
                    className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
                  >
                    Xem bài học
                  </Link>
                  <Link to={`/flashcards/${deck.activityId}`}>
                    <Button size="sm">
                      Bắt đầu ôn
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        {/* Personal Vocabulary Notebook */}
        <section className="space-y-3.5">
          <h2 className="text-lg font-bold text-[var(--text-primary)]">
            Sổ từ cá nhân ({personal.length})
          </h2>

          <Card className="p-5 space-y-4">
            <form
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (!front.trim() || !back.trim()) return
                addCardMutation.mutate()
              }}
            >
              <input
                type="text"
                value={front}
                onChange={(e) => setFront(e.target.value)}
                placeholder="Từ tiếng Anh (VD: itinerary)"
                required
                className="h-10 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
              />
              <input
                type="text"
                value={back}
                onChange={(e) => setBack(e.target.value)}
                placeholder="Nghĩa tiếng Việt (VD: lịch trình)"
                required
                className="h-10 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
              />
              <input
                type="text"
                value={example}
                onChange={(e) => setExample(e.target.value)}
                placeholder="Câu ví dụ (tùy chọn)"
                className="h-10 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)] sm:col-span-2 focus:border-[var(--brand-primary)] focus:outline-none"
              />
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                <select
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  aria-label="Gắn vào khóa học"
                  className="h-9 rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-xs text-[var(--text-primary)]"
                >
                  {(coursesQuery.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      Thuộc khóa: {c.title}
                    </option>
                  ))}
                </select>
                <Button type="submit" size="sm" disabled={addCardMutation.isPending}>
                  <Plus className="h-3.5 w-3.5" />
                  Thêm vào sổ từ
                </Button>
              </div>
            </form>

            {personal.length === 0 ? (
              <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                Chưa có từ cá nhân nào. Thêm từ mới bạn gặp khi đọc đề hoặc xem bài giảng.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-default)] border-t border-[var(--border-default)] pt-2">
                {personal.map((card) => {
                  const isEditing = editingCardId === card.id
                  if (isEditing) {
                    return (
                      <div key={card.id} className="py-3 space-y-2">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            value={editFront}
                            onChange={(e) => setEditFront(e.target.value)}
                            className="h-9 rounded-xl border border-[var(--brand-primary)] bg-[var(--bg-canvas)] px-3 text-sm"
                          />
                          <input
                            type="text"
                            value={editBack}
                            onChange={(e) => setEditBack(e.target.value)}
                            className="h-9 rounded-xl border border-[var(--brand-primary)] bg-[var(--bg-canvas)] px-3 text-sm"
                          />
                        </div>
                        <input
                          type="text"
                          value={editExample}
                          onChange={(e) => setEditExample(e.target.value)}
                          placeholder="Câu ví dụ"
                          className="h-9 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-xs"
                        />
                        <div className="flex justify-end gap-1.5">
                          <Button size="sm" variant="ghost" onClick={() => setEditingCardId(null)}>
                            <X className="h-3.5 w-3.5" /> Hủy
                          </Button>
                          <Button size="sm" onClick={() => editCardMutation.mutate(card.id)}>
                            <Check className="h-3.5 w-3.5" /> Lưu
                          </Button>
                        </div>
                      </div>
                    )
                  }
                  return (
                  <div key={card.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[var(--text-primary)]">{card.front}</span>
                        <span className="text-[var(--text-muted)]">—</span>
                        <span className="text-sm text-[var(--brand-primary)] font-medium">
                          {card.back}
                        </span>
                      </div>
                      {card.example && (
                        <p className="mt-0.5 text-xs italic text-[var(--text-secondary)]">
                          “{card.example}”
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => speakEnglish(card.front)}
                        aria-label={`Nghe phát âm ${card.front}`}
                        className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--brand-primary)] cursor-pointer"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCardId(card.id)
                          setEditFront(card.front)
                          setEditBack(card.back)
                          setEditExample(card.example ?? '')
                        }}
                        aria-label={`Sửa từ ${card.front}`}
                        className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCardMutation.mutate(card.id)}
                        aria-label={`Xóa từ ${card.front}`}
                        className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  )
                })}
              </div>
            )}
          </Card>
        </section>

        {/* Due Reviews Schedule */}
        <section className="space-y-3.5">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-[var(--brand-primary)]" />
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              Lịch ôn thẻ ({cardReviews.length})
            </h2>
          </div>

          <Card className="p-5">
            {cardReviews.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
                Đã ôn xong toàn bộ thẻ đến hạn!
              </p>
            ) : (
              <div className="space-y-3">
                {cardReviews.map((rev) => {
                  const isDueNow = new Date(rev.dueAt).getTime() <= Date.now()
                  return (
                    <div
                      key={rev.id}
                      className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)]/70 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          {rev.title}
                        </p>
                        <Badge tone={isDueNow ? 'warning' : 'info'}>
                          {isDueNow ? 'Đến hạn' : new Date(rev.dueAt).toLocaleDateString('vi-VN')}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => rescheduleMutation.mutate({ id: rev.id, days: 1 })}
                          className="rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
                        >
                          Dời +1 ngày
                        </button>
                        <button
                          type="button"
                          onClick={() => rescheduleMutation.mutate({ id: rev.id, days: 3 })}
                          className="rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
                        >
                          Dời +3 ngày
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </section>
      </div>
    </div>
  )
}

