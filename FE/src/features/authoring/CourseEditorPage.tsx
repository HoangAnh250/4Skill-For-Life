import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  FileUp,
  Layers,
  Lock,
  Plus,
  Save,
  Share2,
  Trash2,
} from 'lucide-react'
import { learningService } from '@/api/service'
import type { Activity, ActivityInput, ActivityType, CourseInput, LessonSummary } from '@/api/types'
import { formatActivityTypeLabel, formatTemplateLabel } from '@/lib/format'
import { canEditCourse, canReorderCourse, isCourseOwner } from '@/lib/permissions'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { ErrorState, ForbiddenState, PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

const TEMPLATES: Array<{ id: CourseInput['template']; label: string }> = [
  { id: 'standard', label: 'Standard Course' },
  { id: 'dayBased', label: 'Day-based Course (Theo ngày)' },
  { id: 'skillBased', label: 'Skill-based Course (Theo kỹ năng)' },
  { id: 'practice', label: 'Practice Course' },
  { id: 'examPreparation', label: 'Exam Preparation' },
  { id: 'vocabulary', label: 'Vocabulary Course' },
  { id: 'custom', label: 'Custom Course' },
]

const ACTIVITY_TYPES: ActivityType[] = [
  'ACT01', 'ACT02', 'ACT03', 'ACT04', 'ACT05', 'ACT06', 'ACT07', 'ACT08',
  'ACT09', 'ACT10', 'ACT11', 'ACT12', 'ACT13', 'ACT14', 'ACT15', 'ACT16', 'ACT17',
]

export function CourseEditorPage() {
  const { courseId = 'new' } = useParams()
  const isNew = courseId === 'new'
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  // New Course form
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('TOEIC')
  const [template, setTemplate] = useState<CourseInput['template']>('standard')

  // Chapter / Lesson / Activity forms
  const [newChapterTitle, setNewChapterTitle] = useState('')
  const [selectedChapterId, setSelectedChapterId] = useState('')
  const [newLessonTitle, setNewLessonTitle] = useState('')
  const [selectedLessonId, setSelectedLessonId] = useState('')

  const [actTitle, setActTitle] = useState('')
  const [actType, setActType] = useState<ActivityType>('ACT01')
  const [actUrl, setActUrl] = useState('')
  const [actRequired, setActRequired] = useState(true)

  // Quick Paper / Deck editor state
  const [deckText, setDeckText] = useState('deadline | hạn chót | We met the deadline.\nagenda | chương trình họp | Please send the agenda.')
  const [paperPrompt, setPaperPrompt] = useState('When does the workshop start?')
  const [paperAnswer, setPaperAnswer] = useState('B')
  const [paperPassagesText, setPaperPassagesText] = useState('')
  const [paperPrepSeconds, setPaperPrepSeconds] = useState<string>('')
  const [paperRespSeconds, setPaperRespSeconds] = useState<string>('')
  const [paperMinWords, setPaperMinWords] = useState<string>('')

  const profileQuery = useQuery({
    queryKey: ['profile'],
    queryFn: () => learningService.getProfile(),
  })

  const outlineQuery = useQuery({
    queryKey: ['outline', courseId],
    queryFn: () => learningService.getOutline(courseId),
    enabled: !isNew,
  })

  const lessonQuery = useQuery({
    queryKey: ['lesson', selectedLessonId],
    queryFn: () => learningService.getLesson(selectedLessonId),
    enabled: Boolean(selectedLessonId),
  })

  const createCourseMutation = useMutation({
    mutationFn: () => learningService.createCourse({ title: title.trim(), category: category.trim(), template }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['courses'] })
      pushToast({
        tone: 'success',
        title: 'Đã tạo khóa học mới (Private)',
        description: created.title,
      })
      navigate(`/courses/${created.id}/edit`, { replace: true })
    },
  })

  const createChapterMutation = useMutation({
    mutationFn: () => learningService.createChapter(courseId, { title: newChapterTitle.trim() }),
    onSuccess: (ch) => {
      setNewChapterTitle('')
      setSelectedChapterId(ch.id)
      void queryClient.invalidateQueries({ queryKey: ['outline', courseId] })
      pushToast({ tone: 'success', title: `Đã thêm chương "${ch.title}"` })
    },
  })

  const createLessonMutation = useMutation({
    mutationFn: (chapterId: string) =>
      learningService.createLesson(chapterId, {
        title: newLessonTitle.trim(),
        status: 'unpublished',
        allowManual: true,
      }),
    onSuccess: (ls) => {
      setNewLessonTitle('')
      setSelectedLessonId(ls.id)
      void queryClient.invalidateQueries({ queryKey: ['outline', courseId] })
      pushToast({ tone: 'success', title: `Đã tạo bài nháp "${ls.title}" (Unpublished)` })
    },
  })

  const togglePublishMutation = useMutation({
    mutationFn: (ls: LessonSummary) =>
      learningService.editLesson(ls.id, {
        title: ls.title,
        status: ls.status === 'published' ? 'unpublished' : 'published',
        day: ls.day,
        allowManual: ls.allowManual,
      }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['outline', courseId] })
      void queryClient.invalidateQueries({ queryKey: ['lesson', updated.id] })
      pushToast({
        tone: 'success',
        title: updated.status === 'published' ? 'Đã xuất bản bài học' : 'Đã chuyển về bản nháp',
      })
    },
    onError: (err) => {
      pushToast({
        tone: 'danger',
        title: 'Không thể đổi trạng thái bài',
        description: err instanceof Error ? err.message : 'Kiểm tra lại nội dung bài học.',
      })
    },
  })

  const createActivityMutation = useMutation({
    mutationFn: () =>
      learningService.createActivity(selectedLessonId, {
        title: actTitle.trim(),
        type: actType,
        required: actRequired,
        estimatedSeconds: 300,
        resources: actUrl.trim()
          ? [{
              kind: actType === 'ACT01' && /^https:\/\/drive\.google\.com\//i.test(actUrl.trim())
                ? 'driveVideo'
                : 'external',
              title: actTitle.trim(),
              url: actUrl.trim(),
            }]
          : [],
      }),
    onSuccess: () => {
      setActTitle('')
      setActUrl('')
      void queryClient.invalidateQueries({ queryKey: ['lesson', selectedLessonId] })
      void queryClient.invalidateQueries({ queryKey: ['outline', courseId] })
      pushToast({ tone: 'success', title: 'Đã thêm hoạt động học tập' })
    },
  })

  const moveItemMutation = useMutation({
    mutationFn: (move: { kind: 'chapter' | 'activity'; itemId: string; parentId: string; index: number }) =>
      learningService.moveItem(courseId, move),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['outline', courseId] })
      if (selectedLessonId) void queryClient.invalidateQueries({ queryKey: ['lesson', selectedLessonId] })
      pushToast({ tone: 'success', title: 'Đã cập nhật thứ tự (quyền chủ khóa)' })
    },
  })

  const updateActivityThresholdMutation = useMutation({
    mutationFn: ({ act, minScorePercent }: { act: Activity; minScorePercent?: number }) => {
      // C06 & C07: Omit minScorePercent when disabled; preserve resourceId on existing resources!
      const payload: ActivityInput = {
        title: act.title,
        type: act.type,
        required: act.required,
        estimatedSeconds: act.estimatedSeconds,
        resources: act.resources.map((r) => ({ ...r })),
        ...(act.text !== undefined ? { text: act.text } : {}),
        ...(act.cues !== undefined ? { cues: act.cues } : {}),
        ...(act.minWatchPercent !== undefined ? { minWatchPercent: act.minWatchPercent } : {}),
        ...(minScorePercent !== undefined ? { minScorePercent } : {}),
      }
      return learningService.editActivity(act.id, payload)
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['lesson', selectedLessonId] })
      void queryClient.invalidateQueries({ queryKey: ['flashcard-decks'] })
      pushToast({
        tone: 'success',
        title:
          updated.minScorePercent != null
            ? `Đã đặt ngưỡng đạt ${updated.minScorePercent}%`
            : 'Đã tắt ngưỡng điểm đạt (chỉ cần trả lời đủ bộ)',
      })
    },
  })

  const saveDeckMutation = useMutation({
    mutationFn: (activityId: string) => {
      const cards = deckText
        .split('\n')
        .map((line) => line.split('|').map((s) => s.trim()))
        .filter((parts) => parts[0] && parts[1])
        .map(([front, back, example]) => ({ front, back, example: example || undefined }))
      return learningService.saveDeck(activityId, { title: 'Bộ thẻ biên soạn', cards })
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['flashcard-decks'] })
      void queryClient.invalidateQueries({ queryKey: ['outline', courseId] })
      pushToast({ tone: 'success', title: `Đã lưu bộ thẻ (${saved.length} thẻ)` })
    },
  })

  const savePaperMutation = useMutation({
    mutationFn: (activityId: string) => {
      const passages = paperPassagesText
        .split(/\n---\n/)
        .map((s) => s.trim())
        .filter(Boolean)
      const prepNum = paperPrepSeconds.trim() !== '' ? Number(paperPrepSeconds) : undefined
      const respNum = paperRespSeconds.trim() !== '' ? Number(paperRespSeconds) : undefined
      const minWNum = paperMinWords.trim() !== '' ? Number(paperMinWords) : undefined
      return learningService.savePaper(activityId, {
        title: 'Đề biên soạn',
        durationSeconds: 900,
        questions: [
          {
            type: 'single',
            prompt: paperPrompt,
            options: [
              { key: 'A', text: 'Option A' },
              { key: 'B', text: 'Option B' },
            ],
            resources: [],
            tags: ['custom'],
            answer: [paperAnswer],
            ...(passages.length > 0 ? { passages } : {}),
            ...(prepNum !== undefined && Number.isFinite(prepNum) && prepNum >= 0
              ? { prepSeconds: Math.floor(prepNum) }
              : {}),
            ...(respNum !== undefined && Number.isFinite(respNum) && respNum >= 1
              ? { responseSeconds: Math.floor(respNum) }
              : {}),
            ...(minWNum !== undefined && Number.isFinite(minWNum) && minWNum >= 0
              ? { minWords: Math.floor(minWNum) }
              : {}),
          },
        ],
      })
    },
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Đã lưu đề thi / trắc nghiệm (savePaper)' })
    },
  })

  const deleteCourseMutation = useMutation({
    mutationFn: () => learningService.deleteCourse(courseId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['courses'] })
      pushToast({
        tone: 'warning',
        title: 'Đã chuyển khóa học vào Thùng rác',
        description: 'Bạn có thể khôi phục trong vòng 15 ngày tại trang Thùng rác.',
      })
      navigate('/trash')
    },
  })

  if (isNew) {
    return (
      <div className="mx-auto max-w-xl space-y-6">
        <Link
          to="/courses"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay về Thư viện khóa học
        </Link>

        <Card className="p-6 sm:p-8 space-y-5">
          <div>
            <Badge tone="brand">
              <Lock className="h-3 w-3" /> Mặc định Riêng tư
            </Badge>
            <h1 className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
              Tạo khóa học mới
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Khóa mới chỉ hiển thị với riêng bạn cho tới khi bạn chủ động chia sẻ.
            </p>
          </div>

          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (!title.trim() || !category.trim()) return
              createCourseMutation.mutate()
            }}
          >
            <label className="block space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
              Tên khóa học *
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Luyện nghe TOEIC Part 3–4 chuyên sâu"
                required
                className="mt-1 h-11 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 text-sm text-[var(--text-primary)]"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                Danh mục *
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  required
                  className="mt-1 h-11 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 text-sm text-[var(--text-primary)]"
                />
              </label>

              <label className="block space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                Mẫu khóa học
                <select
                  value={template}
                  onChange={(e) => setTemplate(e.target.value as CourseInput['template'])}
                  className="mt-1 h-11 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)]"
                >
                  {TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Link to="/courses">
                <Button variant="outline">Hủy</Button>
              </Link>
              <Button type="submit" disabled={createCourseMutation.isPending}>
                <Plus className="h-4 w-4" />
                {createCourseMutation.isPending ? 'Đang tạo...' : 'Tạo khóa Private'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    )
  }

  if (outlineQuery.isLoading) return <PageSkeleton cards={3} />
  if (outlineQuery.isError) {
    return (
      <ErrorState
        message={outlineQuery.error instanceof Error ? outlineQuery.error.message : 'Không thể tải khóa học.'}
        onRetry={() => void outlineQuery.refetch()}
      />
    )
  }

  const outline = outlineQuery.data!
  const { course, chapters } = outline
  const canEdit = canEditCourse(course, profileQuery.data)
  const canReorder = canReorderCourse(course, profileQuery.data)
  const owner = isCourseOwner(course, profileQuery.data)

  if (!canEdit) {
    return (
      <ForbiddenState
        title="Bạn không có quyền biên soạn khóa học này"
        description="Cần quyền Chủ khóa hoặc Editor để tạo chương, bài học và hoạt động. Thử đổi vai trò sang Chủ khóa ở nút Mock Dev."
        action={
          <Link to={`/courses/${courseId}`}>
            <Button variant="outline">Quay lại trang khóa học</Button>
          </Link>
        }
      />
    )
  }

  const activeChapterId = selectedChapterId || chapters[0]?.id || ''
  const activeLesson = lessonQuery.data

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/courses/${courseId}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay về {course.title}
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/courses/${courseId}/import`}>
            <Button size="sm" variant="outline">
              <FileUp className="h-3.5 w-3.5" />
              Nhập liệu (Import)
            </Button>
          </Link>
          <Link to={`/courses/${courseId}/sharing`}>
            <Button size="sm" variant="secondary">
              <Share2 className="h-3.5 w-3.5" />
              Chia sẻ & Phân quyền
            </Button>
          </Link>
          {owner && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => deleteCourseMutation.mutate()}
              className="text-[var(--status-danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Chuyển thùng rác
            </Button>
          )}
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">{formatTemplateLabel(course.template)}</Badge>
          <Badge tone="neutral">{course.visibility}</Badge>
          {canReorder ? (
            <Badge tone="success">Chủ khóa · Có quyền sắp xếp</Badge>
          ) : (
            <Badge tone="info">Editor · Không có quyền sắp xếp</Badge>
          )}
        </div>
        <h1 className="mt-2 text-2xl font-bold text-[var(--text-primary)]">
          Biên soạn 4 cấp · {course.title}
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        {/* LEFT: Chapters & Lessons Tree */}
        <Card className="p-5 space-y-5">
          <div className="space-y-2">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              1. Cấu trúc Chương & Bài học
            </h2>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (!newChapterTitle.trim()) return
                createChapterMutation.mutate()
              }}
            >
              <input
                type="text"
                value={newChapterTitle}
                onChange={(e) => setNewChapterTitle(e.target.value)}
                aria-label="Tên chương mới"
                placeholder="Tên chương mới (VD: Tuần 2 · Thì hiện tại)..."
                className="h-9.5 flex-1 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-xs"
              />
              <Button size="sm" type="submit" disabled={createChapterMutation.isPending}>
                <Plus className="h-3.5 w-3.5" /> Thêm chương
              </Button>
            </form>
          </div>

          <div className="space-y-3">
            {chapters.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                Chưa có chương nào. Hãy tạo chương đầu tiên ở trên.
              </p>
            ) : (
              chapters.map((ch, chIdx) => (
                <div
                  key={ch.id}
                  className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)]/70 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedChapterId(ch.id)}
                      className="text-left text-sm font-bold text-[var(--text-primary)] hover:text-[var(--brand-primary)] cursor-pointer"
                    >
                      {ch.title} ({ch.lessons.length})
                    </button>
                    {canReorder && chapters.length > 1 && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={chIdx === 0}
                          onClick={() =>
                            moveItemMutation.mutate({
                              kind: 'chapter',
                              itemId: ch.id,
                              parentId: courseId,
                              index: chIdx - 1,
                            })
                          }
                          aria-label="Đưa chương lên"
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={chIdx === chapters.length - 1}
                          onClick={() =>
                            moveItemMutation.mutate({
                              kind: 'chapter',
                              itemId: ch.id,
                              parentId: courseId,
                              index: chIdx + 1,
                            })
                          }
                          aria-label="Đưa chương xuống"
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Lessons inside chapter */}
                  <div className="space-y-1.5">
                    {ch.lessons.map((ls) => (
                      <div
                        key={ls.id}
                        className={cn(
                          'flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors',
                          selectedLessonId === ls.id
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]'
                            : 'border-[var(--border-default)] bg-[var(--bg-surface)]',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedLessonId(ls.id)}
                          className="flex-1 text-left font-semibold text-[var(--text-primary)] truncate cursor-pointer"
                        >
                          {ls.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePublishMutation.mutate(ls)}
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer',
                            ls.status === 'published'
                              ? 'bg-[var(--status-success-bg)] text-[var(--status-success)]'
                              : 'bg-[var(--status-warning-bg)] text-[var(--status-warning)]',
                          )}
                        >
                          {ls.status === 'published' ? 'Published' : 'Unpublished'}
                        </button>
                      </div>
                    ))}
                  </div>

                  {activeChapterId === ch.id && (
                    <form
                      className="flex gap-1.5 pt-1"
                      onSubmit={(e) => {
                        e.preventDefault()
                        if (!newLessonTitle.trim()) return
                        createLessonMutation.mutate(ch.id)
                      }}
                    >
                      <input
                        type="text"
                        value={newLessonTitle}
                        onChange={(e) => setNewLessonTitle(e.target.value)}
                        aria-label="Tên bài nháp mới"
                        placeholder="Thêm bài nháp mới vào chương này..."
                        className="h-8.5 flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs"
                      />
                      <Button size="sm" variant="secondary" type="submit">
                        + Bài
                      </Button>
                    </form>
                  )}
                </div>
              ))
            )}
          </div>
        </Card>

        {/* RIGHT: Activities & Paper/Deck Editor */}
        <Card className="p-5 space-y-5">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            2. Hoạt động học tập trong bài ({activeLesson?.title ?? 'Chọn một bài bên trái'})
          </h2>

          {!selectedLessonId ? (
            <p className="py-12 text-center text-sm text-[var(--text-muted)]">
              Bấm vào một bài học bên trái để thêm hoạt động (`ACT01`–`ACT17`), soạn đề hoặc bộ thẻ Flashcard.
            </p>
          ) : (
            <div className="space-y-5">
              {/* Create Activity Form */}
              <form
                className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 space-y-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!actTitle.trim()) return
                  createActivityMutation.mutate()
                }}
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={actTitle}
                    onChange={(e) => setActTitle(e.target.value)}
                    placeholder="Tên hoạt động (VD: Bài giảng Unit 2)"
                    required
                    className="h-9.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs"
                  />
                  <select
                    value={actType}
                    onChange={(e) => setActType(e.target.value as ActivityType)}
                    aria-label="Loại hoạt động"
                    className="h-9.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs"
                  >
                    {ACTIVITY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t} · {formatActivityTypeLabel(t)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="url"
                    value={actUrl}
                    onChange={(e) => setActUrl(e.target.value)}
                    placeholder="Link tài nguyên (YouTube/Drive/Web - tùy chọn)"
                    className="h-9 flex-1 min-w-[200px] rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={actRequired}
                      onChange={(e) => setActRequired(e.target.checked)}
                      className="accent-[var(--brand-primary)]"
                    />
                    Bắt buộc
                  </label>
                  <Button size="sm" type="submit" disabled={createActivityMutation.isPending}>
                    <Plus className="h-3.5 w-3.5" /> Thêm hoạt động
                  </Button>
                </div>
              </form>

              {/* Activity List */}
              <div className="space-y-2.5">
                {(activeLesson?.activities ?? []).map((act, idx) => (
                  <div
                    key={act.id}
                    className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[var(--text-primary)]">{act.title}</p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {act.type} · {formatActivityTypeLabel(act.type)} ·{' '}
                          {act.required ? 'Bắt buộc' : 'Tùy chọn'}
                        </p>
                      </div>
                      {canReorder && (activeLesson?.activities.length ?? 0) > 1 && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              moveItemMutation.mutate({
                                kind: 'activity',
                                itemId: act.id,
                                parentId: selectedLessonId,
                                index: idx - 1,
                              })
                            }
                            aria-label="Đưa hoạt động lên"
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === (activeLesson?.activities.length ?? 1) - 1}
                            onClick={() =>
                              moveItemMutation.mutate({
                                kind: 'activity',
                                itemId: act.id,
                                parentId: selectedLessonId,
                                index: idx + 1,
                              })
                            }
                            aria-label="Đưa hoạt động xuống"
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Inline Deck Editor for ACT08 + C06 minScorePercent threshold control */}
                    {act.type === 'ACT08' && (
                      <div className="rounded-xl bg-[var(--bg-canvas)] p-3 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] pb-2.5">
                          <span className="text-xs font-medium text-[var(--text-secondary)]">
                            Ngưỡng hoàn thành (MC / Gõ chữ):{' '}
                            <strong className="font-mono-num text-[var(--text-primary)]">
                              {act.minScorePercent != null ? `${act.minScorePercent}%` : 'Không đặt ngưỡng'}
                            </strong>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant={act.minScorePercent === 80 ? 'primary' : 'outline'}
                              disabled={updateActivityThresholdMutation.isPending}
                              onClick={() =>
                                updateActivityThresholdMutation.mutate({ act, minScorePercent: 80 })
                              }
                            >
                              Đặt 80%
                            </Button>
                            <Button
                              size="sm"
                              variant={act.minScorePercent == null ? 'secondary' : 'outline'}
                              disabled={updateActivityThresholdMutation.isPending}
                              onClick={() =>
                                updateActivityThresholdMutation.mutate({ act, minScorePercent: undefined })
                              }
                            >
                              Tắt ngưỡng
                            </Button>
                          </div>
                        </div>

                        <p className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-primary)]">
                          <Layers className="h-3.5 w-3.5" /> Soạn nhanh bộ thẻ (mỗi dòng: Mặt trước | Mặt sau | Ví dụ)
                        </p>
                        <textarea
                          rows={3}
                          value={deckText}
                          onChange={(e) => setDeckText(e.target.value)}
                          className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-2.5 font-mono-num text-xs"
                        />
                        <Button size="sm" variant="secondary" onClick={() => saveDeckMutation.mutate(act.id)}>
                          <Save className="h-3.5 w-3.5" /> Lưu bộ thẻ (saveDeck)
                        </Button>
                      </div>
                    )}

                    {/* Inline Paper Editor for ACT07 / ACT14 (C04 explicit fields) */}
                    {(act.type === 'ACT07' || act.type === 'ACT14') && (
                      <div className="rounded-xl bg-[var(--bg-canvas)] p-3 space-y-2.5">
                        <p className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-primary)]">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Soạn nhanh câu hỏi đề (savePaper · v1.1)
                        </p>
                        <input
                          type="text"
                          value={paperPrompt}
                          onChange={(e) => setPaperPrompt(e.target.value)}
                          className="h-9 w-full rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs"
                        />
                        <textarea
                          rows={2}
                          value={paperPassagesText}
                          onChange={(e) => setPaperPassagesText(e.target.value)}
                          placeholder="Đoạn văn passages[] (tùy chọn, phân tách nhiều đoạn bằng dòng ---)"
                          className="w-full rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-2.5 text-xs"
                        />
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <input
                            type="number"
                            min={0}
                            value={paperPrepSeconds}
                            onChange={(e) => setPaperPrepSeconds(e.target.value)}
                            placeholder="prepSeconds (≥ 0)"
                            className="h-8 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs"
                          />
                          <input
                            type="number"
                            min={1}
                            value={paperRespSeconds}
                            onChange={(e) => setPaperRespSeconds(e.target.value)}
                            placeholder="responseSeconds (≥ 1)"
                            className="h-8 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs"
                          />
                          <input
                            type="number"
                            min={0}
                            value={paperMinWords}
                            onChange={(e) => setPaperMinWords(e.target.value)}
                            placeholder="minWords (≥ 0)"
                            className="h-8 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs"
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={paperAnswer}
                            onChange={(e) => setPaperAnswer(e.target.value)}
                            className="h-8 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs"
                          >
                            <option value="A">Đáp án đúng: A</option>
                            <option value="B">Đáp án đúng: B</option>
                          </select>
                          <Button size="sm" variant="secondary" onClick={() => savePaperMutation.mutate(act.id)}>
                            <Save className="h-3.5 w-3.5" /> Lưu đề (savePaper)
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}

