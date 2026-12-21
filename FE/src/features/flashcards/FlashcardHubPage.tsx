import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  CalendarClock,
  Check,
  CheckSquare,
  Edit3,
  Layers,
  Plus,
  Search,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react'
import { learningService } from '@/api/service'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

interface DeckActivityItem {
  courseId: string
  courseTitle: string
  chapterTitle: string
  lessonId: string
  activityId: string
  title: string
  cardCount: number
}

async function discoverDecks(): Promise<DeckActivityItem[]> {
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
        const deckActs = lessons.flatMap((entry) => {
          if (!entry) return []
          return entry.lesson.activities
            .filter((act) => act.type === 'ACT08')
            .map((act) => ({
              courseId: course.id,
              courseTitle: course.title,
              chapterTitle: entry.chapterTitle,
              lessonId: entry.lesson.id,
              activityId: act.id,
              title: act.title,
            }))
        })
        return await Promise.all(
          deckActs.map(async (item) => {
            const cards = await learningService.listCards(item.activityId)
            return { ...item, cardCount: cards.length }
          }),
        )
      } catch {
        return [] as DeckActivityItem[]
      }
    }),
  )
  return perCourse.flat()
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
  const navigate = useNavigate()
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [example, setExample] = useState('')
  const [courseId, setCourseId] = useState('00000000-0000-4000-8000-000000000600')
  const [editingCardId, setEditingCardId] = useState<string | null>(null)
  const [editFront, setEditFront] = useState('')
  const [editBack, setEditBack] = useState('')
  const [editExample, setEditExample] = useState('')
  const [deckSearch, setDeckSearch] = useState('')
  const [selectedDecks, setSelectedDecks] = useState<Record<string, boolean>>({})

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

  const decks = decksQuery.data ?? []
  const personal = personalQuery.data ?? []
  const cardReviews = (reviewsQuery.data ?? []).filter((r) => r.kind === 'card')

  const filteredDecks = useMemo(() => {
    const q = deckSearch.trim().toLowerCase()
    if (!q) return decks
    return decks.filter((d) =>
      `${d.title} ${d.chapterTitle} ${d.courseTitle}`.toLowerCase().includes(q),
    )
  }, [decks, deckSearch])

  const groupedByCourse = useMemo(() => {
    const map = new Map<
      string,
      { courseId: string; courseTitle: string; items: DeckActivityItem[] }
    >()
    for (const d of filteredDecks) {
      const existing = map.get(d.courseId)
      if (!existing) {
        map.set(d.courseId, { courseId: d.courseId, courseTitle: d.courseTitle, items: [d] })
      } else {
        existing.items.push(d)
      }
    }
    return Array.from(map.values())
  }, [filteredDecks])

  const selectedDeckItems = decks.filter((d) => selectedDecks[d.activityId])
  const selectedTotalCards = selectedDeckItems.reduce((sum, d) => sum + d.cardCount, 0)

  const handleStudySelected = () => {
    if (selectedDeckItems.length === 0) return
    if (selectedDeckItems.length === 1) {
      navigate(`/flashcards/${selectedDeckItems[0].activityId}`)
      return
    }
    const params = new URLSearchParams({
      decks: selectedDeckItems.map((d) => d.activityId).join(','),
      title: `Ôn gộp ${selectedDeckItems.length} học phần (${selectedTotalCards} thẻ)`,
    })
    navigate(`/flashcards/multi?${params.toString()}`)
  }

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

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              Flashcard & Ôn từ vựng
            </h1>
            <span className="font-mono-num text-sm font-medium text-[var(--text-muted)]">
              ({decks.length} bộ)
            </span>
          </div>
          <p className="text-sm font-normal text-[var(--text-secondary)]">
            Lật thẻ 3D, Trắc nghiệm & Gõ chữ — quản lý theo Chương / Chủ đề và chọn gộp nhiều phần từ Khóa học.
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

      {/* Course Decks — Grouped by Course & Chapter with Multi-Select */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-[var(--brand-primary)]" />
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              Bộ thẻ từ vựng theo khóa học ({filteredDecks.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={deckSearch}
                onChange={(e) => setDeckSearch(e.target.value)}
                aria-label="Tìm kiếm chủ đề hoặc bộ thẻ"
                placeholder="Tìm chủ đề, Day..."
                className="h-9 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] pl-9 pr-3.5 text-xs text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
              />
            </div>

            {selectedDeckItems.length > 0 && (
              <Button size="sm" onClick={handleStudySelected}>
                <Layers className="h-3.5 w-3.5" />
                Ôn gộp {selectedDeckItems.length} bộ ({selectedTotalCards} thẻ)
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>

        {groupedByCourse.length === 0 ? (
          <EmptyState
            title="Chưa tìm thấy bộ thẻ phù hợp"
            description="Bộ thẻ từ vựng trong các khóa học của bạn sẽ hiển thị theo từng khóa tại đây."
          />
        ) : (
          <div className="space-y-5">
            {groupedByCourse.map((group) => (
              <div key={group.courseId} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone="brand">{group.courseTitle}</Badge>
                    <span className="text-xs text-[var(--text-muted)]">
                      {group.items.length} học phần
                    </span>
                  </div>
                  <Link
                    to={`/courses/${group.courseId}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-primary)] hover:underline"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Quản lý & chọn phần trong Khóa học →
                  </Link>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {group.items.map((deck) => {
                    const checked = Boolean(selectedDecks[deck.activityId])
                    return (
                      <Card
                        key={deck.activityId}
                        interactive
                        className={cn(
                          'flex flex-col justify-between p-5 space-y-4',
                          checked && 'border-[var(--brand-primary)] ring-1 ring-[var(--brand-primary)]',
                        )}
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#fdf4e6] text-[#b4690e] dark:bg-[#332717] dark:text-[#f5c77c] border border-[var(--border-default)]">
                                <Layers className="h-4 w-4" />
                              </span>
                              <span className="truncate rounded-full bg-[#fdf4e6] text-[#8a4d08] dark:bg-[#44331d] dark:text-[#f5c77c] px-2.5 py-0.5 text-[11px] font-medium">
                                {deck.chapterTitle}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedDecks((prev) => ({
                                  ...prev,
                                  [deck.activityId]: !prev[deck.activityId],
                                }))
                              }
                              aria-label={`Chọn bộ thẻ ${deck.title} để ôn gộp`}
                              title="Tick để ôn gộp nhiều bộ thẻ"
                              className="rounded-[6px] p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--brand-primary)] cursor-pointer"
                            >
                              {checked ? (
                                <CheckSquare className="h-4.5 w-4.5 text-[var(--brand-primary)]" />
                              ) : (
                                <Square className="h-4.5 w-4.5" />
                              )}
                            </button>
                          </div>

                          <div>
                            <h3 className="text-[17px] font-semibold leading-snug text-[var(--text-primary)]">
                              {deck.title}
                            </h3>
                            <p className="mt-1 font-mono-num text-[13px] font-normal text-[var(--text-muted)]">
                              {deck.cardCount} thẻ từ vựng
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-default)] pt-3">
                          <Link
                            to={`/courses/${deck.courseId}`}
                            className="text-[13px] font-normal text-[var(--text-muted)] hover:text-[var(--brand-primary)]"
                          >
                            Mở trong khóa
                          </Link>
                          <Link to={`/flashcards/${deck.activityId}`}>
                            <Button size="sm" variant="secondary">
                              Bắt đầu ôn
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </div>
                      </Card>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        {/* Personal Vocabulary Notebook */}
        <section className="space-y-3.5">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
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
                aria-label="Từ tiếng Anh"
                placeholder="Từ tiếng Anh (VD: itinerary)"
                required
                className="h-9.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
              />
              <input
                type="text"
                value={back}
                onChange={(e) => setBack(e.target.value)}
                aria-label="Nghĩa tiếng Việt"
                placeholder="Nghĩa tiếng Việt (VD: lịch trình)"
                required
                className="h-9.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
              />
              <input
                type="text"
                value={example}
                onChange={(e) => setExample(e.target.value)}
                aria-label="Câu ví dụ"
                placeholder="Câu ví dụ (tùy chọn)"
                className="h-9.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)] sm:col-span-2 focus:border-[var(--brand-primary)] focus:outline-none"
              />
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                <select
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  aria-label="Gắn vào khóa học"
                  className="h-9 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)]"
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
                            className="h-9 rounded-[8px] border border-[var(--brand-primary)] bg-[var(--bg-canvas)] px-3 text-sm"
                          />
                          <input
                            type="text"
                            value={editBack}
                            onChange={(e) => setEditBack(e.target.value)}
                            className="h-9 rounded-[8px] border border-[var(--brand-primary)] bg-[var(--bg-canvas)] px-3 text-sm"
                          />
                        </div>
                        <input
                          type="text"
                          value={editExample}
                          onChange={(e) => setEditExample(e.target.value)}
                          placeholder="Câu ví dụ"
                          className="h-9 w-full rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-xs"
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
