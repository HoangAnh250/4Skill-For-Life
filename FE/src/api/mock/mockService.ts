import {
  ApiError,
  type Access,
  type AccessInput,
  type Activity,
  type ActivityInput,
  type AdminStats,
  type AdminUser,
  type Answers,
  type Asset,
  type AssetInput,
  type Attempt,
  type AttemptSummary,
  type Card,
  type CardInput,
  type Change,
  type Chapter,
  type ChapterInput,
  type Checkpoint,
  type Commit,
  type Course,
  type CourseInput,
  type Deck,
  type DeckGroup,
  type DeckSummary,
  type Feedback,
  type Flags,
  type Folder,
  type FolderInput,
  type Forgot,
  type Grant,
  type GrantInput,
  type ImportInput,
  type Incident,
  type IncidentInput,
  type Inspection,
  type Invite,
  type InviteInput,
  type Lesson,
  type LessonAction,
  type LessonInput,
  type LessonSummary,
  type Library,
  type ListCoursesParams,
  type ListDecksParams,
  type ListPracticeActivitiesParams,
  type Login,
  type Mark,
  type MarkInput,
  type Move,
  type Outline,
  type Paper,
  type PersonalCard,
  type Plan,
  type PlanInput,
  type PracticeItem,
  type Preferences,
  type Preview,
  type Profile,
  type ProfileInput,
  type Question,
  type Register,
  type Reset,
  type Resource,
  type ResourceInput,
  type ResourceProgress,
  type Result,
  type Review,
  type ReviewInput,
  type Run,
  type RunInput,
  type Schedule,
  type Scope,
  type Skill,
  type Start,
  type Stats,
  type Task,
  type Tile,
  type TrashItem,
  type Upload,
  type UploadInput,
  type Usage,
} from '@/api/types'
import {
  FULL_ETS_DEMO_ACTIVITY_ID,
  FULL_ETS_DEMO_ATTEMPT_ID,
  getActiveMockProfile,
  getMockDb,
  getMockScenarios,
  persistMockDb,
  READING_P56_QUIZ_ID,
  READING_P7_EXAM_ID,
  SAMPLE_SUBMITTED_ATTEMPT_ID,
  SW_EXAM_ACTIVITY_ID,
  SW_EXAM_ATTEMPT_ID,
} from './mockStore'

const delay = (ms = 130) => new Promise((resolve) => setTimeout(resolve, ms))

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T
}

/** Unicode NFC + trim + collapse spaces + case-insensitive, keeping Vietnamese diacritics (C06) */
function normalizeDeckText(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
}

function resolveEffectiveRunId(
  db: ReturnType<typeof getMockDb>,
  courseId: string,
  lessonRunId: string | null | undefined,
): string | null {
  if (lessonRunId) return lessonRunId
  const runs = db.runs[courseId] ?? []
  const courseRun = runs.find((r) => r.kind === 'course') ?? runs[0]
  return courseRun?.id ?? null
}

function computeLessonV11Meta(db: ReturnType<typeof getMockDb>, lesson: Lesson) {
  const activityTypes = Array.from(new Set(lesson.activities.map((a) => a.type)))
  const deckActivities = lesson.activities.filter((a) => a.type === 'ACT08')
  const deckIds = deckActivities.map((a) => a.id)
  const cardCount = deckIds.reduce((sum, id) => sum + (db.decks[id]?.length ?? 0), 0)
  const firstExam = lesson.activities.find(
    (a): a is Activity & { type: 'ACT07' | 'ACT14' } => a.type === 'ACT07' || a.type === 'ACT14',
  )
  const primaryExamActivity = firstExam
    ? { id: firstExam.id, title: firstExam.title, type: firstExam.type }
    : undefined
  return {
    activityTypes,
    deckIds,
    cardCount,
    ...(primaryExamActivity ? { primaryExamActivity } : {}),
  }
}

function enrichLessonSummary(
  db: ReturnType<typeof getMockDb>,
  summary: LessonSummary,
  courseId: string,
): LessonSummary {
  const full = db.lessons[summary.id]
  if (!full) {
    return {
      ...summary,
      courseId,
      runId: resolveEffectiveRunId(db, courseId, null),
      activityTypes: [],
      deckIds: [],
      cardCount: 0,
    }
  }
  const meta = computeLessonV11Meta(db, full)
  return {
    ...summary,
    progress: deepClone(full.progress),
    courseId,
    runId: resolveEffectiveRunId(db, courseId, full.runId),
    ...meta,
  }
}

function enrichLesson(db: ReturnType<typeof getMockDb>, lesson: Lesson): Lesson {
  const clone = deepClone(lesson)
  clone.runId = resolveEffectiveRunId(db, clone.courseId, clone.runId)
  Object.assign(clone, computeLessonV11Meta(db, clone))
  return clone
}

function isSameResourceSource(a: ResourceInput, b: Resource): boolean {
  if (a.kind !== b.kind) return false
  if (a.kind === 'pdf' || a.kind === 'image' || a.kind === 'audio') {
    return a.assetId === b.assetId
  }
  if (a.kind === 'youtube') {
    return a.youtubeId === b.youtubeId
  }
  return a.url === b.url
}

function materializeResources(inputs: ResourceInput[], existing?: Resource[]): Resource[] {
  const prevById = new Map((existing ?? []).filter((r) => r.resourceId).map((r) => [r.resourceId!, r]))
  return inputs.map((inp) => {
    const prev = inp.resourceId ? prevById.get(inp.resourceId) : undefined
    const keepId = prev && isSameResourceSource(inp, prev) ? prev.resourceId : crypto.randomUUID()
    return {
      ...inp,
      resourceId: keepId,
    }
  })
}

function pickLatestResourceId(entries: ResourceProgress[]): string | null {
  if (entries.length === 0) return null
  const sorted = [...entries].sort((a, b) => {
    const cmp = b.updatedAt.localeCompare(a.updatedAt)
    if (cmp !== 0) return cmp
    return a.resourceId.localeCompare(b.resourceId)
  })
  return sorted[0]?.resourceId ?? null
}

function syncPaperQuestionCompat(q: Paper['questions'][number]): Paper['questions'][number] {
  const next = deepClone(q)
  if (next.passages && next.passages.length > 0) {
    next.passage = next.passages.join('\n---\n')
  }
  const tags = (next.tags ?? []).filter(
    (t) =>
      !(next.prepSeconds !== undefined && t.startsWith('prep:')) &&
      !(next.responseSeconds !== undefined && t.startsWith('resp:')) &&
      !(next.minWords !== undefined && t.startsWith('minWords:')),
  )
  if (next.prepSeconds !== undefined) tags.push(`prep:${next.prepSeconds}`)
  if (next.responseSeconds !== undefined) tags.push(`resp:${next.responseSeconds}`)
  if (next.minWords !== undefined) tags.push(`minWords:${next.minWords}`)
  next.tags = tags
  return next
}

function inferCourseSkills(course: Course): Skill[] {
  if (course.skills && course.skills.length > 0) return course.skills
  const title = course.title.toLowerCase()
  const skills: Skill[] = []
  if (title.includes('nghe') || title.includes('listening')) skills.push('listening')
  if (title.includes('đọc') || title.includes('reading') || title.includes('luyện đề')) skills.push('reading')
  if (title.includes('nói') || title.includes('speaking')) skills.push('speaking')
  if (title.includes('viết') || title.includes('writing')) skills.push('writing')
  if (skills.length === 0) return ['listening', 'reading']
  return skills
}

function applyCoursePersonaAndStress(course: Course): Course {
  const clone = deepClone(course)
  const { persona, longTitlesStress } = getMockScenarios()
  if (persona === 'viewer') {
    clone.permissions = ['viewer']
    if (clone.visibility === 'private') {
      clone.visibility = 'shared'
    }
  }
  if (longTitlesStress && clone.id === '00000000-0000-4000-8000-000000000001') {
    clone.title =
      '48 ngày lấy gốc tiếng Anh toàn diện cho người mới bắt đầu — Lộ trình Ngữ pháp, Phát âm và Phản xạ cơ bản 2026'
  }
  return clone
}

function applyLessonStress(lesson: Lesson): Lesson {
  const clone = deepClone(lesson)
  const { longTitlesStress } = getMockScenarios()
  if (longTitlesStress && clone.id === '00000000-0000-4000-8000-000000000004') {
    clone.title =
      'Day 01 · [ Cô Vũ Mai Phương ] Unit 1 - Thể khẳng định và phủ định của động từ to be (Tài liệu + Đề thi online + Đáp án chi tiết)'
  }
  return clone
}

function maybeThrowNetworkOrForbidden(allowForbidden = false): void {
  const scenarios = getMockScenarios()
  if (scenarios.simulateNetworkError) {
    throw new ApiError(500, {
      code: 'MOCK_NETWORK_ERROR',
      message: 'Không thể kết nối tới máy chủ (mô phỏng lỗi mạng). Vui lòng thử lại.',
      traceId: 'mock-net-err',
      errors: [],
    })
  }
  if (allowForbidden && scenarios.forceForbidden) {
    throw new ApiError(403, {
      code: 'FORBIDDEN',
      message: 'Bạn không còn quyền truy cập nội dung này. Quyền xem có thể đã bị chủ khóa thu hồi.',
      traceId: 'mock-403',
      errors: [],
    })
  }
}

function recalculateProgress(lessonId: string): void {
  const db = getMockDb()
  const lesson = db.lessons[lessonId]
  if (!lesson) return

  const totalAct = lesson.activities.length
  const doneAct = lesson.activities.filter((a) => a.completed).length
  const percent = totalAct === 0 ? null : Math.round((doneAct / totalAct) * 100)

  const requiredActivities = lesson.activities.filter((a) => a.required)
  const lessonCompleted =
    requiredActivities.length > 0
      ? requiredActivities.every((a) => a.completed)
      : totalAct > 0 && doneAct === totalAct

  lesson.progress = {
    done: doneAct,
    total: totalAct,
    percent,
    firstCompletedAt:
      lesson.progress.firstCompletedAt ??
      (lessonCompleted ? new Date().toISOString() : null),
  }

  const outline = db.outlines[lesson.courseId]
  if (outline) {
    let publishedTotal = 0
    let publishedDone = 0

    for (const ch of outline.chapters) {
      for (const ls of ch.lessons) {
        if (ls.id === lesson.id) {
          ls.progress = deepClone(lesson.progress)
        }
        if (ls.status === 'published') {
          publishedTotal += 1
          if (ls.progress.percent === 100 || (ls.progress.total > 0 && ls.progress.done === ls.progress.total)) {
            publishedDone += 1
          }
        }
      }
    }

    const coursePercent =
      publishedTotal === 0 ? null : Math.round((publishedDone / publishedTotal) * 100)
    const courseProgress = {
      done: publishedDone,
      total: publishedTotal,
      percent: coursePercent,
      firstCompletedAt:
        outline.course.progress.firstCompletedAt ??
        (publishedTotal > 0 && publishedDone === publishedTotal
          ? new Date().toISOString()
          : null),
    }

    outline.course.progress = deepClone(courseProgress)
    const listEntry = db.courses.find((c) => c.id === lesson.courseId)
    if (listEntry) {
      listEntry.progress = deepClone(courseProgress)
    }
  }

  persistMockDb()
}

/** Answer keys for mock auto-grading of objective questions (kept in mock layer, never exposed before submit) */
const MOCK_ANSWER_KEYS: Record<string, { expected: string[]; explanation: string }> = {
  '00000000-0000-4000-8000-000000000510': {
    expected: ['B'],
    explanation: '8:45 là giờ có mặt (Arrive by 8:45). Buổi workshop bắt đầu lúc 9:00 am.',
  },
  '00000000-0000-4000-8000-000000000511': {
    expected: ['B'],
    explanation: 'Địa điểm tổ chức ghi rõ trong thông báo là Room 4.',
  },
  '00000000-0000-4000-8000-000000005101': {
    expected: ['B'],
    explanation: 'Part 1: Câu B mô tả chính xác nhân viên đang trao đổi tài liệu cạnh bàn họp.',
  },
  '00000000-0000-4000-8000-000000005102': {
    expected: ['C'],
    explanation: 'Part 2 (chỉ có 3 đáp án A–C): Đáp án C trả lời trực tiếp câu hỏi về thời gian giao hàng.',
  },
  '00000000-0000-4000-8000-000000005103': {
    expected: ['B'],
    explanation: 'Part 3: Người phụ nữ gọi để đổi sang phòng họp rộng hơn cho buổi briefing khách hàng.',
  },
  '00000000-0000-4000-8000-000000005104': {
    expected: ['C'],
    explanation: 'Part 3 (Graphic): Buổi Client Briefing lúc 14:00 diễn ra ở Room C (Tầng 4).',
  },
  '00000000-0000-4000-8000-000000005105': {
    expected: ['A'],
    explanation: 'Part 3: Người đàn ông nói sẽ gửi lại thư mời lịch họp đã cập nhật.',
  },
  '00000000-0000-4000-8000-000000005106': {
    expected: ['A'],
    explanation: 'Part 5: "by the end of the month" = trước/chậm nhất vào cuối tháng (hạn nộp).',
  },
  '00000000-0000-4000-8000-000000005107': {
    expected: ['A'],
    explanation: 'Part 6: Sau trợ động từ "will" cần động từ nguyên mẫu "reduce".',
  },
  '00000000-0000-4000-8000-000000005108': {
    expected: ['B'],
    explanation: 'Part 6 (Sentence insertion): Câu B bổ sung mạch ý về biện pháp tiết kiệm điện trong văn phòng.',
  },
  '00000000-0000-4000-8000-000000005109': {
    expected: ['B'],
    explanation: 'Part 7 (Văn bản 1): Notice ghi rõ "Check-in begins at 8:45 AM".',
  },
  '00000000-0000-4000-8000-000000005110': {
    expected: ['C'],
    explanation: 'Part 7 (Văn bản 2): Minh viết email hỏi có thể vào phiên đầu khi tàu đến trễ lúc 9:10 AM không.',
  },
  '00000000-0000-4000-8000-000000005201': {
    expected: ['C'],
    explanation: 'Part 5: Cần trạng từ "carefully" bổ nghĩa cho động từ "review".',
  },
}

function buildQuestionsForActivity(activity: Activity): Question[] {
  if (activity.id === FULL_ETS_DEMO_ACTIVITY_ID) {
    const etsTemplate = getMockDb().attempts[FULL_ETS_DEMO_ATTEMPT_ID]
    if (etsTemplate) return deepClone(etsTemplate.questions)
  }
  if (activity.id === SW_EXAM_ACTIVITY_ID) {
    const swTemplate = getMockDb().attempts[SW_EXAM_ATTEMPT_ID]
    if (swTemplate) return deepClone(swTemplate.questions)
  }
  if (activity.id === READING_P56_QUIZ_ID) {
    const etsTemplate = getMockDb().attempts[FULL_ETS_DEMO_ATTEMPT_ID]
    const p56FromEts = (etsTemplate?.questions ?? []).filter((q) => q.part === 5 || q.part === 6)
    return deepClone([
      {
        id: '00000000-0000-4000-8000-000000005201',
        type: 'single',
        part: 5,
        prompt: 'Please review the contract ___ before signing the final page.',
        options: [
          { key: 'A', text: 'care' },
          { key: 'B', text: 'careful' },
          { key: 'C', text: 'carefully' },
          { key: 'D', text: 'carefulness' },
        ],
        resources: [],
        tags: ['part5', 'adverbs'],
      },
      ...p56FromEts,
    ])
  }
  if (activity.id === READING_P7_EXAM_ID) {
    const etsTemplate = getMockDb().attempts[FULL_ETS_DEMO_ATTEMPT_ID]
    return deepClone((etsTemplate?.questions ?? []).filter((q) => q.part === 7))
  }
  if (activity.id === '00000000-0000-4000-8000-000000000503') {
    const templateAttempt = getMockDb().attempts['00000000-0000-4000-8000-000000000505']
    if (templateAttempt) return deepClone(templateAttempt.questions)
  }
  if (activity.type === 'ACT09') {
    return [
      {
        id: '00000000-0000-4000-8000-000000000391',
        type: 'text',
        prompt: 'Nghe đoạn Câu 1–8 và chép lại các cụm từ bạn nghe được.',
        part: 1,
        resources: activity.resources.slice(0, 1),
        tags: ['dictation', 'part1'],
      },
      {
        id: '00000000-0000-4000-8000-000000000392',
        type: 'text',
        prompt: 'Nghe đoạn Câu 9–16 và chép lại các cụm từ bạn nghe được.',
        part: 1,
        resources: activity.resources.slice(1, 2),
        tags: ['dictation', 'part1'],
      },
    ]
  }
  if (activity.type === 'ACT11') {
    return [
      {
        id: '00000000-0000-4000-8000-000000000491',
        type: 'speaking',
        prompt: activity.text || 'Describe a busy train station in your own words.',
        resources: activity.resources,
        tags: ['speaking', 'describe-picture'],
      },
    ]
  }
  if (activity.type === 'ACT12') {
    return [
      {
        id: '00000000-0000-4000-8000-000000000492',
        type: 'writing',
        prompt: activity.text || 'A client asks to move a meeting. Suggest two available times.',
        resources: activity.resources,
        tags: ['writing', 'email'],
      },
    ]
  }
  return []
}

function findActivityById(activityId: string): { lesson: Lesson; activity: Activity } | null {
  const db = getMockDb()
  for (const lesson of Object.values(db.lessons)) {
    const act = lesson.activities.find((a) => a.id === activityId)
    if (act) return { lesson, activity: act }
  }
  return null
}

let expiredTriggeredAssets = new Set<string>()

export function resetExpiredTriggerCache(): void {
  expiredTriggeredAssets = new Set<string>()
}

export const mockLearningService = {
  async getProfile(): Promise<Profile> {
    await delay(80)
    return getActiveMockProfile()
  },

  async getUsage(): Promise<Usage> {
    await delay(100)
    return deepClone(getMockDb().usage)
  },

  async getPreferences(): Promise<Preferences> {
    await delay(80)
    return deepClone(getMockDb().preferences)
  },

  async savePreferences(input: Preferences): Promise<Preferences> {
    await delay(120)
    const db = getMockDb()
    db.preferences = deepClone(input)
    persistMockDb()
    return deepClone(db.preferences)
  },

  async getDashboard(): Promise<Tile[]> {
    await delay(140)
    maybeThrowNetworkOrForbidden(false)
    const scenarios = getMockScenarios()
    if (scenarios.emptyDashboard) {
      return []
    }

    const db = getMockDb()
    const profile = getActiveMockProfile()
    const tiles: Tile[] = deepClone(db.dashboardBase)

    const w05 = tiles.find((t) => t.widget === 'W05')
    if (w05 && w05.items[0]?.targetId) {
      const targetLesson = db.lessons[w05.items[0].targetId]
      if (targetLesson) {
        w05.items[0].detail = `48 ngày lấy gốc · ${targetLesson.progress.done}/${targetLesson.progress.total} hoạt động`
      }
    }

    const w08 = tiles.find((t) => t.widget === 'W08')
    if (w08 && w08.items[0]) {
      const dueCount = db.reviews.filter((r) => r.kind === 'card').length
      w08.items[0].value = dueCount
    }

    const extraTiles: Tile[] = [
      {
        widget: 'W01',
        items: [
          {
            title: `Chào ${profile.fullName}`,
            detail: 'Sẵn sàng duy trì nhịp học tiếng Anh hôm nay.',
          },
        ],
      },
      {
        widget: 'W02',
        items: [{ title: 'Chuỗi ngày học', value: 5, unit: 'ngày liên tiếp' }],
      },
      {
        widget: 'W03',
        items: [
          {
            title: 'Thời gian học hôm nay',
            value: Math.round(db.todayStudySeconds / 60),
            unit: `/ ${profile.dailyMinutes ?? 60} phút`,
          },
        ],
      },
      {
        widget: 'W04',
        items: [
          {
            title: 'Hoàn thành Day 01 · To be',
            detail: '48 ngày lấy gốc',
            target: 'lesson',
            targetId: '00000000-0000-4000-8000-000000000004',
          },
          {
            title: 'Luyện nghe Part 1 · 10 tracks',
            detail: 'TOEIC Nghe – Đọc',
            target: 'lesson',
            targetId: '00000000-0000-4000-8000-000000000202',
          },
          {
            title: `Ôn ${db.reviews.filter((r) => r.kind === 'card').length} thẻ Flashcard đến hạn`,
            detail: 'Từ vựng Flashcard',
            target: 'review',
            targetId: '00000000-0000-4000-8000-000000000603',
          },
        ],
      },
      {
        widget: 'W06',
        items: db.courses.slice(0, 3).map((c) => ({
          title: c.title,
          value: c.progress.percent ?? undefined,
          unit: '%',
          detail: `${c.progress.done}/${c.progress.total} bài`,
          target: 'course',
          targetId: c.id,
        })),
      },
      {
        widget: 'W07',
        items: [{ title: 'Từ vựng đã học', value: 42 + db.personalCards.length, unit: 'từ trong tháng' }],
      },
      {
        widget: 'W09',
        items: [
          { title: 'Listening', value: 310, unit: '/ 425 mục tiêu' },
          { title: 'Reading', value: 280, unit: '/ 375 mục tiêu' },
        ],
      },
      {
        widget: 'W11',
        items: [
          { title: 'T2', value: 35, unit: 'p' },
          { title: 'T3', value: 50, unit: 'p' },
          { title: 'T4', value: 20, unit: 'p' },
          { title: 'T5', value: 45, unit: 'p' },
          { title: 'T6', value: 60, unit: 'p' },
          { title: 'T7', value: 30, unit: 'p' },
          { title: 'CN', value: Math.round(db.todayStudySeconds / 60), unit: 'p' },
        ],
      },
      {
        widget: 'W13',
        items: db.attemptSummaries.slice(0, 3).map((a) => ({
          title: a.title,
          detail: a.state === 'submitted' ? 'Đã nộp' : 'Đang làm dở',
          value: a.scorePercent ?? undefined,
          unit: a.scorePercent !== null ? '%' : undefined,
          target: 'attempt',
          targetId: a.id,
        })),
      },
      {
        widget: 'W15',
        items: db.recentOpened.map((r) => ({
          title: r.title,
          detail: r.detail,
          target: 'lesson',
          targetId: r.lessonId,
        })),
      },
      {
        widget: 'W16',
        items: [
          { title: 'Luyện nghe Part 1', detail: '10 audio tracks + PDF', target: 'lesson', targetId: '00000000-0000-4000-8000-000000000202' },
          { title: 'Ôn Flashcard SRS', detail: 'Day 01 · At work', target: 'card', targetId: '00000000-0000-4000-8000-000000000603' },
          { title: 'Làm Mini Test Reading', detail: 'Part 7 · Đoạn văn chung', target: 'attempt', targetId: '00000000-0000-4000-8000-000000000505' },
        ],
      },
      {
        widget: 'W17',
        items: [
          {
            title: 'Part 1 · Photos of People',
            detail: 'Đề xuất theo kỹ năng ưu tiên Listening',
            target: 'lesson',
            targetId: '00000000-0000-4000-8000-000000000202',
          },
        ],
      },
      {
        widget: 'W18',
        items: [
          {
            title: 'reschedule (v)',
            detail: 'đổi lịch — "Can we reschedule the meeting?"',
          },
        ],
      },
      {
        widget: 'W19',
        items: [
          {
            title: 'Thử thách 2 phút · Part 7 Notice',
            detail: 'Đọc nhanh thông báo ngắn và trả lời 2 câu hỏi',
            target: 'attempt',
            targetId: '00000000-0000-4000-8000-000000000505',
          },
        ],
      },
      {
        widget: 'W20',
        items: db.marks.slice(0, 3).map((m) => ({
          title: m.body || m.quote || 'Đánh dấu bài học',
          detail: m.labels.join(', ') || m.kind,
          target: 'mark',
          targetId: m.id,
        })),
      },
    ]

    for (const tile of extraTiles) {
      if (!tiles.some((t) => t.widget === tile.widget)) {
        tiles.push(tile)
      }
    }

    return tiles
  },

  async listCourses(params: ListCoursesParams = {}): Promise<Course[]> {
    await delay(130)
    maybeThrowNetworkOrForbidden(false)
    const scenarios = getMockScenarios()
    if (scenarios.emptyCourses) {
      return []
    }

    const db = getMockDb()
    const profile = getActiveMockProfile()
    let list = db.courses.map(applyCoursePersonaAndStress)

    const tab = params.tab ?? 'all'
    list = list.filter((c) => {
      switch (tab) {
        case 'owned':
          return c.owner.id === profile.id
        case 'learning':
          return !c.archived && (c.progress.percent === null || c.progress.percent < 100)
        case 'completed':
          return c.progress.percent === 100
        case 'shared':
          return c.visibility === 'shared'
        case 'public':
          return c.visibility === 'public'
        case 'favorite':
          return c.favorite
        case 'archived':
          return c.archived
        case 'all':
        default:
          return !c.archived
      }
    })

    if (params.q && params.q.trim()) {
      const needle = params.q.trim().toLowerCase()
      list = list.filter(
        (c) =>
          c.title.toLowerCase().includes(needle) ||
          c.category.toLowerCase().includes(needle) ||
          c.owner.fullName.toLowerCase().includes(needle),
      )
    }

    if (params.skill) {
      list = list.filter((c) => inferCourseSkills(c).includes(params.skill!))
    }

    return list
  },

  async setFlags(courseId: string, flags: Flags): Promise<Course> {
    await delay(100)
    maybeThrowNetworkOrForbidden(false)
    const db = getMockDb()
    const course = db.courses.find((c) => c.id === courseId)
    if (!course) {
      throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy khóa học.' })
    }
    course.favorite = flags.favorite
    course.archived = flags.archived
    if (db.outlines[courseId]) {
      db.outlines[courseId].course.favorite = flags.favorite
      db.outlines[courseId].course.archived = flags.archived
    }
    persistMockDb()
    return applyCoursePersonaAndStress(course)
  },

  async getOutline(courseId: string): Promise<Outline> {
    await delay(130)
    maybeThrowNetworkOrForbidden(true)
    const db = getMockDb()
    const outline = db.outlines[courseId]
    if (!outline) {
      throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy mục lục khóa học.' })
    }
    const clone = deepClone(outline)
    clone.course = applyCoursePersonaAndStress(clone.course)
    clone.runId = resolveEffectiveRunId(db, courseId, null)
    clone.chapters = clone.chapters.map((ch) => ({
      ...ch,
      lessons: ch.lessons.map((ls) => enrichLessonSummary(db, ls, courseId)),
    }))
    return clone
  },

  async getPlan(courseId: string): Promise<Plan> {
    await delay(90)
    const db = getMockDb()
    const plan = db.plans[courseId]
    if (!plan) {
      throw new ApiError(404, {
        code: 'PLAN_NOT_FOUND',
        message: 'Chưa thiết lập kế hoạch học cho khóa này.',
      })
    }
    return deepClone(plan)
  },

  async savePlan(courseId: string, input: PlanInput): Promise<Plan> {
    await delay(130)
    const db = getMockDb()
    const outline = db.outlines[courseId]
    const totalLessons = outline
      ? outline.chapters.reduce((sum, ch) => sum + ch.lessons.length, 0)
      : 1
    const daysNeeded = Math.max(1, Math.ceil(totalLessons / Math.max(1, input.lessonsPerDay)))
    const start = new Date(input.startDate)
    const finish = new Date(start.getTime() + daysNeeded * 86400000)

    const plan: Plan = {
      ...input,
      courseId,
      finishDate: Number.isNaN(finish.getTime()) ? null : finish.toISOString().slice(0, 10),
    }
    db.plans[courseId] = plan
    persistMockDb()
    return deepClone(plan)
  },

  async getLesson(lessonId: string): Promise<Lesson> {
    await delay(130)
    maybeThrowNetworkOrForbidden(true)
    const db = getMockDb()
    const lesson = db.lessons[lessonId]
    if (!lesson) {
      throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy bài học.' })
    }
    return applyLessonStress(enrichLesson(db, lesson))
  },

  async startRun(courseId: string, input: RunInput): Promise<Run> {
    await delay(120)
    maybeThrowNetworkOrForbidden(true)
    const db = getMockDb()
    const runId = crypto.randomUUID()
    const outline = db.outlines[courseId]
    const run: Run = {
      ...input,
      id: runId,
      startedAt: new Date().toISOString(),
      progress: outline ? deepClone(outline.course.progress) : { done: 0, total: 1, percent: 0, firstCompletedAt: null },
      seconds: 0,
    }
    if (!db.runs[courseId]) db.runs[courseId] = []
    db.runs[courseId].unshift(run)

    for (const lesson of Object.values(db.lessons)) {
      if (lesson.courseId === courseId && !lesson.runId) {
        lesson.runId = runId
      }
    }
    persistMockDb()
    return deepClone(run)
  },

  async listRuns(courseId: string): Promise<Run[]> {
    await delay(100)
    maybeThrowNetworkOrForbidden(false)
    const db = getMockDb()
    return deepClone(db.runs[courseId] ?? [])
  },

  async requestAccess(assetId: string, input: AccessInput): Promise<Access> {
    await delay(100)
    maybeThrowNetworkOrForbidden(true)
    const scenarios = getMockScenarios()

    if (scenarios.simulateExpiredMediaOnce && !expiredTriggeredAssets.has(assetId)) {
      expiredTriggeredAssets.add(assetId)
      return {
        url: `https://example.org/mock-assets/${assetId}?action=${input.action}&expired=1`,
        expiresAt: new Date(Date.now() - 5000).toISOString(),
        mode: 'stream',
      }
    }

    return {
      url: `https://example.org/mock-assets/${assetId}?action=${input.action}&token=${Date.now()}`,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      mode: 'stream',
    }
  },

  async preparePrivateUpload(input: UploadInput, _purpose: 'avatar' | 'recording' | 'submission' = 'recording'): Promise<Upload> {
    await delay(120)
    maybeThrowNetworkOrForbidden(false)
    const db = getMockDb()
    const personal = db.usage.personal
    if (personal.usedBytes + personal.reservedBytes + input.bytes > personal.limitBytes) {
      throw new ApiError(409, {
        code: 'QUOTA_EXCEEDED',
        message: 'Dung lượng cá nhân (1 GB) không đủ để lưu bản ghi này.',
        errors: [],
      })
    }
    const id = crypto.randomUUID()
    db.pendingUploads[id] = {
      courseId: null,
      folderId: null,
      displayName: input.displayName,
      originalName: input.originalName,
      relativePath: input.relativePath,
      mimeType: input.mimeType,
      bytes: input.bytes,
    }
    db.usage.personal.reservedBytes += input.bytes
    persistMockDb()
    return {
      id,
      putUrl: `https://example.org/r2-private-upload/${id}`,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      contentType: input.mimeType,
    }
  },

  async finishUpload(uploadId: string): Promise<Asset> {
    await delay(120)
    const db = getMockDb()
    const profile = getActiveMockProfile()
    const existing = db.privateAssets[uploadId]
    if (existing) return deepClone(existing)

    const pending = db.pendingUploads[uploadId]
    const bytes = pending?.bytes ?? 48_000
    db.usage.personal.reservedBytes = Math.max(0, db.usage.personal.reservedBytes - bytes)
    db.usage.personal.usedBytes += bytes
    db.usage.system.usedBytes += bytes

    const asset: Asset = {
      id: uploadId,
      displayName: pending?.displayName ?? 'Speaking recording',
      folderId: pending?.folderId ?? null,
      originalName: pending?.originalName ?? 'recording.webm',
      relativePath: pending?.relativePath ?? pending?.originalName ?? 'recording.webm',
      mimeType: pending?.mimeType ?? 'audio/webm',
      bytes,
      provider: 'r2',
      uploaderId: profile.id,
    }
    if (pending?.courseId) {
      if (!db.assetsByCourse[pending.courseId]) db.assetsByCourse[pending.courseId] = []
      db.assetsByCourse[pending.courseId].unshift(asset)
    } else {
      db.privateAssets[uploadId] = asset
    }
    delete db.pendingUploads[uploadId]
    persistMockDb()
    return deepClone(asset)
  },

  async saveProgress(activityId: string, checkpoint: Checkpoint): Promise<Activity> {
    await delay(110)
    maybeThrowNetworkOrForbidden(true)
    const db = getMockDb()

    // Idempotent replay by eventId (C06/C07 — never double-count study_events)
    if (db.processedEvents[checkpoint.eventId]) {
      return deepClone(db.processedEvents[checkpoint.eventId])
    }

    const found = findActivityById(activityId)
    if (!found) {
      throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy hoạt động.' })
    }
    const { lesson: foundLesson, activity: foundActivity } = found

    // C07: Validate resourceId when supplied
    if (checkpoint.resourceId !== undefined) {
      const existsRes = (foundActivity.resources ?? []).some(
        (r) => r.resourceId === checkpoint.resourceId,
      )
      if (!existsRes) {
        throw new ApiError(422, {
          code: 'INVALID_RESOURCE',
          message: 'Tài nguyên không thuộc hoạt động hiện tại.',
          errors: [{ field: 'resourceId', message: 'resourceId không hợp lệ.' }],
        })
      }
    }

    // C06: ACT08 complete validation & server-side scoring
    if (checkpoint.action === 'complete' && foundActivity.type === 'ACT08') {
      const dc = checkpoint.deckCompletion
      if (!dc) {
        throw new ApiError(422, {
          code: 'DECK_COMPLETION_REQUIRED',
          message: 'Hoàn thành bộ thẻ ACT08 yêu cầu trường deckCompletion.',
          errors: [{ field: 'deckCompletion', message: 'Thiếu dữ liệu hoàn thành bộ thẻ.' }],
        })
      }

      const deckCards = db.decks[activityId] ?? []
      if (deckCards.length === 0) {
        throw new ApiError(422, {
          code: 'EMPTY_DECK',
          message: 'Không thể hoàn thành bộ thẻ rỗng.',
          errors: [{ field: 'deckCompletion', message: 'Bộ thẻ không có thẻ nào.' }],
        })
      }

      const seenIds = new Set<string>()
      for (const outcome of dc.outcomes) {
        if (seenIds.has(outcome.cardId)) {
          throw new ApiError(422, {
            code: 'DUPLICATE_CARD_OUTCOME',
            message: 'Danh sách kết quả có cardId bị lặp.',
            errors: [{ field: 'deckCompletion.outcomes', message: 'Trùng cardId.' }],
          })
        }
        seenIds.add(outcome.cardId)
      }

      const cardById = new Map(deckCards.map((c) => [c.id, c]))
      if (seenIds.size !== deckCards.length || Array.from(seenIds).some((id) => !cardById.has(id))) {
        throw new ApiError(422, {
          code: 'INCOMPLETE_DECK_COVERAGE',
          message: 'Cần hoàn thành đủ toàn bộ thẻ hiện hành của bộ thẻ.',
          errors: [{ field: 'deckCompletion.outcomes', message: 'Tập cardId không khớp bộ thẻ hiện hành.' }],
        })
      }

      if (dc.mode === 'flip') {
        foundActivity.lastDeckScorePercent = null
        foundActivity.completed = true
      } else {
        let correctCount = 0
        for (const outcome of dc.outcomes) {
          if (!outcome.response || !outcome.response.trim()) {
            throw new ApiError(422, {
              code: 'MISSING_RESPONSE',
              message: 'Chế độ trắc nghiệm và gõ chữ bắt buộc gửi nội dung trả lời cho từng thẻ.',
              errors: [{ field: 'deckCompletion.outcomes', message: 'Thiếu response.' }],
            })
          }
          const card = cardById.get(outcome.cardId)!
          const expected = dc.direction === 'frontToBack' ? card.back : card.front
          if (normalizeDeckText(outcome.response) === normalizeDeckText(expected)) {
            correctCount += 1
          }
        }
        const deckSize = deckCards.length
        const scorePercent = Math.round((correctCount / deckSize) * 10000) / 100
        const passed =
          foundActivity.minScorePercent == null
            ? true
            : correctCount * 100 >= foundActivity.minScorePercent * deckSize
        foundActivity.lastDeckScorePercent = scorePercent
        if (passed) {
          foundActivity.completed = true
        }
      }
    } else if (checkpoint.action === 'complete') {
      foundActivity.completed = true
    } else if (checkpoint.action === 'reopen') {
      foundActivity.completed = false
    }

    const delta = Math.min(120, Math.max(0, Math.round(checkpoint.elapsedSeconds)))
    foundActivity.actualSeconds += delta
    db.todayStudySeconds += delta
    const runList = db.runs[foundLesson.courseId] ?? []
    const matchedRun = runList.find((r) => r.id === checkpoint.runId)
    if (matchedRun) matchedRun.seconds += delta

    if (checkpoint.positionMs !== undefined) foundActivity.positionMs = checkpoint.positionMs
    if (checkpoint.page !== undefined) foundActivity.page = checkpoint.page

    // C07: Per-resource progress & lastResourceId
    if (checkpoint.resourceId) {
      const nowIso = new Date().toISOString()
      if (!foundActivity.resourceProgress) foundActivity.resourceProgress = []
      const existingEntry = foundActivity.resourceProgress.find(
        (rp) => rp.resourceId === checkpoint.resourceId,
      )
      if (existingEntry) {
        if (checkpoint.positionMs !== undefined) existingEntry.positionMs = checkpoint.positionMs
        if (checkpoint.page !== undefined) existingEntry.page = checkpoint.page
        existingEntry.updatedAt = nowIso
      } else {
        const entry: ResourceProgress = {
          resourceId: checkpoint.resourceId,
          updatedAt: nowIso,
          ...(checkpoint.positionMs !== undefined ? { positionMs: checkpoint.positionMs } : {}),
          ...(checkpoint.page !== undefined ? { page: checkpoint.page } : {}),
        }
        foundActivity.resourceProgress.push(entry)
      }
      foundActivity.lastResourceId = pickLatestResourceId(foundActivity.resourceProgress)
    }

    if (!foundLesson.runId) {
      foundLesson.runId = checkpoint.runId
    }

    const snapshot = deepClone(foundActivity)
    db.processedEvents[checkpoint.eventId] = snapshot
    recalculateProgress(foundLesson.id)
    return snapshot
  },

  async setLessonProgress(lessonId: string, body: LessonAction): Promise<Lesson> {
    await delay(120)
    maybeThrowNetworkOrForbidden(true)
    const db = getMockDb()
    const lesson = db.lessons[lessonId]
    if (!lesson) {
      throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy bài học.' })
    }
    if (!lesson.allowManual && body.action === 'complete') {
      throw new ApiError(409, {
        code: 'MANUAL_NOT_ALLOWED',
        message: 'Bài học này không bật đánh dấu hoàn thành thủ công.',
      })
    }
    if (body.action === 'complete') {
      const blockedByThreshold = lesson.activities.find(
        (act) => act.required && act.minScorePercent != null && !act.completed,
      )
      if (blockedByThreshold) {
        throw new ApiError(409, {
          code: 'THRESHOLD_NOT_MET',
          message: `Hoạt động "${blockedByThreshold.title}" yêu cầu đạt tối thiểu ${blockedByThreshold.minScorePercent}% trước khi hoàn thành bài.`,
        })
      }
    }
    const targetCompleted = body.action === 'complete'
    for (const act of lesson.activities) {
      if (act.required || targetCompleted === false) {
        act.completed = targetCompleted
      }
    }
    if (!lesson.runId) lesson.runId = body.runId
    recalculateProgress(lesson.id)
    return applyLessonStress(enrichLesson(db, lesson))
  },

  async listMarks(lessonId?: string): Promise<Mark[]> {
    await delay(90)
    maybeThrowNetworkOrForbidden(false)
    const db = getMockDb()
    const list = lessonId
      ? db.marks.filter((m) => m.lessonId === lessonId)
      : db.marks
    return deepClone(list)
  },

  async createMark(input: MarkInput): Promise<Mark> {
    await delay(110)
    maybeThrowNetworkOrForbidden(true)
    const db = getMockDb()
    const mark: Mark = {
      ...input,
      id: crypto.randomUUID(),
    }
    db.marks.unshift(mark)
    persistMockDb()
    return deepClone(mark)
  },

  async updateMark(markId: string, input: MarkInput): Promise<Mark> {
    await delay(100)
    maybeThrowNetworkOrForbidden(false)
    const db = getMockDb()
    const idx = db.marks.findIndex((m) => m.id === markId)
    if (idx === -1) throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy ghi chú.' })
    db.marks[idx] = { ...input, id: markId }
    persistMockDb()
    return deepClone(db.marks[idx])
  },

  async deleteMark(markId: string): Promise<void> {
    await delay(90)
    const db = getMockDb()
    db.marks = db.marks.filter((m) => m.id !== markId)
    persistMockDb()
  },

  async moveItem(courseId: string, move: Move): Promise<void> {
    await delay(120)
    const db = getMockDb()
    const profile = getActiveMockProfile()
    const outline = db.outlines[courseId]
    if (!outline) throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy khóa học.' })
    if (outline.course.owner.id !== profile.id) {
      throw new ApiError(403, { code: 'OWNER_ONLY', message: 'Chỉ chủ khóa mới được thay đổi thứ tự.' })
    }

    if (move.kind === 'activity') {
      const lesson = db.lessons[move.parentId]
      if (!lesson) return
      const idx = lesson.activities.findIndex((a) => a.id === move.itemId)
      if (idx === -1) return
      const [item] = lesson.activities.splice(idx, 1)
      lesson.activities.splice(Math.max(0, Math.min(move.index, lesson.activities.length)), 0, item)
      persistMockDb()
    } else if (move.kind === 'chapter') {
      const idx = outline.chapters.findIndex((c) => c.id === move.itemId)
      if (idx === -1) return
      const [item] = outline.chapters.splice(idx, 1)
      outline.chapters.splice(Math.max(0, Math.min(move.index, outline.chapters.length)), 0, item)
      persistMockDb()
    }
  },

  // ================= API v1.1.0 CATALOGS & BATCH (C01, C02, C05) =================

  async listPracticeActivities(params?: ListPracticeActivitiesParams): Promise<PracticeItem[]> {
    await delay(110)
    maybeThrowNetworkOrForbidden(false)
    const db = getMockDb()
    const scenarios = getMockScenarios()
    if (scenarios.emptyCourses) return []

    const qNeedle = params?.q?.trim().toLowerCase() ?? ''
    const items: PracticeItem[] = []

    for (const rawCourse of db.courses) {
      if (params?.courseId && rawCourse.id !== params.courseId) continue
      const isExamBank = rawCourse.template === 'examPreparation'
      if (params?.source === 'examBank' && !isExamBank) continue
      if (params?.source === 'course' && isExamBank) continue

      const course = applyCoursePersonaAndStress(rawCourse)
      const outline = db.outlines[rawCourse.id]
      if (!outline) continue

      for (const ch of outline.chapters) {
        for (const lsSummary of ch.lessons) {
          if (lsSummary.status !== 'published') continue
          const lesson = db.lessons[lsSummary.id]
          if (!lesson) continue
          const runId = resolveEffectiveRunId(db, rawCourse.id, lesson.runId)
          for (const act of lesson.activities) {
            if (act.type !== 'ACT07' && act.type !== 'ACT14') continue
            if (qNeedle) {
              const hay = `${act.title} ${course.title} ${ch.title} ${lesson.title}`.toLowerCase()
              if (!hay.includes(qNeedle)) continue
            }
            items.push({
              courseId: course.id,
              lessonId: lesson.id,
              activityId: act.id,
              runId,
              courseTitle: course.title,
              courseTemplate: course.template ?? 'standard',
              chapterTitle: ch.title,
              lessonTitle: lesson.title,
              activityTitle: act.title,
              type: act.type,
              estimatedSeconds: act.estimatedSeconds,
            })
          }
        }
      }
    }

    return deepClone(items)
  },

  async listDecks(params?: ListDecksParams): Promise<DeckSummary[]> {
    await delay(110)
    maybeThrowNetworkOrForbidden(false)
    const db = getMockDb()
    const scenarios = getMockScenarios()
    if (scenarios.emptyCourses) return []

    const qNeedle = params?.q?.trim().toLowerCase() ?? ''
    const now = Date.now()
    const reviewByCardId = new Map(
      db.reviews.filter((r) => r.kind === 'card').map((r) => [r.targetId, r]),
    )
    const items: DeckSummary[] = []

    for (const rawCourse of db.courses) {
      if (params?.courseId && rawCourse.id !== params.courseId) continue
      const course = applyCoursePersonaAndStress(rawCourse)
      const outline = db.outlines[rawCourse.id]
      if (!outline) continue

      for (const ch of outline.chapters) {
        for (const lsSummary of ch.lessons) {
          if (lsSummary.status !== 'published') continue
          const lesson = db.lessons[lsSummary.id]
          if (!lesson) continue
          const runId = resolveEffectiveRunId(db, rawCourse.id, lesson.runId)
          for (const act of lesson.activities) {
            if (act.type !== 'ACT08') continue
            if (qNeedle) {
              const hay = `${act.title} ${ch.title} ${course.title} ${lesson.title}`.toLowerCase()
              if (!hay.includes(qNeedle)) continue
            }
            const cards = db.decks[act.id] ?? []
            let dueCount = 0
            let newCount = 0
            for (const c of cards) {
              const rev = reviewByCardId.get(c.id)
              if (!rev) {
                newCount += 1
              } else if (new Date(rev.dueAt).getTime() <= now) {
                dueCount += 1
              }
            }
            items.push({
              courseId: course.id,
              lessonId: lesson.id,
              activityId: act.id,
              runId,
              courseTitle: course.title,
              chapterTitle: ch.title,
              title: act.title,
              cardCount: cards.length,
              dueCount,
              newCount,
            })
          }
        }
      }
    }

    return deepClone(items)
  },

  async listCardsBatch(activityIds: string[]): Promise<DeckGroup[]> {
    await delay(110)
    maybeThrowNetworkOrForbidden(true)
    const dedup = Array.from(new Set(activityIds.map((id) => id.trim()).filter(Boolean)))
    if (dedup.length === 0) {
      throw new ApiError(422, {
        code: 'VALIDATION_ERROR',
        message: 'Cần truyền ít nhất 1 mã bộ thẻ (activityIds).',
        errors: [{ field: 'activityIds', message: 'Không được rỗng.' }],
      })
    }
    if (dedup.length > 50) {
      throw new ApiError(422, {
        code: 'TOO_MANY_IDS',
        message: 'Tối đa 50 bộ thẻ trong một lần gọi listCardsBatch.',
        errors: [{ field: 'activityIds', message: 'Vượt quá 50 ID.' }],
      })
    }

    const db = getMockDb()
    const accessibleCourseIds = new Set(db.courses.map((c) => c.id))
    const groups: DeckGroup[] = []

    for (const id of dedup) {
      const found = findActivityById(id)
      if (
        !found ||
        found.activity.type !== 'ACT08' ||
        found.lesson.status !== 'published' ||
        !accessibleCourseIds.has(found.lesson.courseId)
      ) {
        throw new ApiError(403, {
          code: 'FORBIDDEN',
          message: 'Bạn không còn quyền truy cập một hoặc nhiều bộ thẻ trong danh sách đã chọn.',
          traceId: 'mock-batch-403',
          errors: [],
        })
      }
      groups.push({
        courseId: found.lesson.courseId,
        lessonId: found.lesson.id,
        activityId: found.activity.id,
        runId: resolveEffectiveRunId(db, found.lesson.courseId, found.lesson.runId),
        cards: deepClone(db.decks[id] ?? []),
      })
    }

    return groups
  },

  // ================= PHASE 2: PRACTICE & ATTEMPTS =================

  async listAttempts(): Promise<AttemptSummary[]> {
    await delay(120)
    maybeThrowNetworkOrForbidden(false)
    return deepClone(getMockDb().attemptSummaries)
  },

  async startAttempt(activityId: string, body: Start): Promise<Attempt> {
    await delay(140)
    maybeThrowNetworkOrForbidden(true)
    const db = getMockDb()

    // Per contract: startAttempt resumes active attempt for same activity & run if one exists
    const activeExisting = Object.values(db.attempts).find(
      (a) => a.activityId === activityId && a.state === 'active',
    )
    if (activeExisting) {
      return deepClone(activeExisting)
    }

    const found = findActivityById(activityId)
    const title = found?.activity.title ?? 'Bài luyện tập'
    const questions = found ? buildQuestionsForActivity(found.activity) : []
    const id = crypto.randomUUID()

    const attempt: Attempt = {
      id,
      activityId,
      runId: body.runId,
      startedAt: new Date().toISOString(),
      deadline: null,
      state: 'active',
      answers: [],
      questions,
    }

    db.attempts[id] = attempt
    db.attemptSummaries.unshift({
      id,
      activityId,
      title,
      startedAt: attempt.startedAt,
      state: 'active',
      scorePercent: null,
    })
    persistMockDb()
    return deepClone(attempt)
  },

  async getAttempt(attemptId: string): Promise<Attempt> {
    await delay(120)
    maybeThrowNetworkOrForbidden(true)
    const attempt = getMockDb().attempts[attemptId]
    if (!attempt) {
      throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy lượt làm bài.' })
    }
    return deepClone(attempt)
  },

  async saveAnswers(attemptId: string, body: Answers): Promise<Attempt> {
    await delay(110)
    maybeThrowNetworkOrForbidden(true)
    const db = getMockDb()
    const attempt = db.attempts[attemptId]
    if (!attempt) {
      throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy lượt làm bài.' })
    }
    if (attempt.state !== 'active') {
      throw new ApiError(409, { code: 'ALREADY_SUBMITTED', message: 'Lượt làm bài đã được chốt nộp.' })
    }
    attempt.answers = deepClone(body.answers)
    persistMockDb()
    return deepClone(attempt)
  },

  async submitAttempt(attemptId: string, body: Answers): Promise<Result> {
    await delay(180)
    maybeThrowNetworkOrForbidden(true)
    const db = getMockDb()
    const attempt = db.attempts[attemptId]
    if (!attempt) {
      throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy lượt làm bài.' })
    }

    // Idempotent return if already submitted
    if (attempt.state === 'submitted' && db.results[attemptId]) {
      return deepClone(db.results[attemptId])
    }

    attempt.answers = deepClone(body.answers)
    attempt.state = 'submitted'

    const answerMap = new Map(attempt.answers.map((a) => [a.questionId, a]))
    let objectiveTotal = 0
    let objectiveCorrect = 0

    const feedback: Feedback[] = attempt.questions.map((q) => {
      const userAns = answerMap.get(q.id)
      const key = MOCK_ANSWER_KEYS[q.id]
      if (key && (q.type === 'single' || q.type === 'multiple')) {
        objectiveTotal += 1
        const chosen = [...(userAns?.values ?? [])].sort().join(',')
        const expected = [...key.expected].sort().join(',')
        const isCorrect = chosen !== '' && chosen === expected
        if (isCorrect) objectiveCorrect += 1
        else {
          // Wrong answer adds a spaced review item
          if (!db.reviews.some((r) => r.kind === 'question' && r.targetId === q.id)) {
            db.reviews.unshift({
              id: crypto.randomUUID(),
              kind: 'question',
              targetId: q.id,
              title: `Câu sai · ${q.prompt}`,
              dueAt: new Date(Date.now() + 86_400_000).toISOString(),
            })
          }
        }
        return {
          questionId: q.id,
          correct: isCorrect,
          expected: key.expected,
          explanation: key.explanation,
        }
      }

      // Subjective (writing/speaking/dictation) -> null score until graded
      return {
        questionId: q.id,
        correct: null,
        explanation: 'Câu tự luận / ghi âm được lưu thành công. Phần chấm tự động hoặc phản hồi chi tiết sẽ kết nối với Backend.',
      }
    })

    const scorePercent =
      objectiveTotal > 0 ? Math.round((objectiveCorrect / objectiveTotal) * 100) : null

    const result: Result = {
      attempt: deepClone(attempt),
      submittedAt: new Date().toISOString(),
      scorePercent,
      feedback,
    }

    db.results[attemptId] = result

    const summary = db.attemptSummaries.find((s) => s.id === attemptId)
    if (summary) {
      summary.state = 'submitted'
      summary.scorePercent = scorePercent
    }

    // Mark parent activity completed
    const found = findActivityById(attempt.activityId)
    if (found) {
      found.activity.completed = true
      found.activity.actualSeconds += 120
      recalculateProgress(found.lesson.id)
    }

    persistMockDb()
    return deepClone(result)
  },

  async getResult(attemptId: string): Promise<Result> {
    await delay(120)
    maybeThrowNetworkOrForbidden(true)
    const db = getMockDb()
    const result = db.results[attemptId]
    if (!result) {
      throw new ApiError(404, {
        code: 'RESULT_NOT_AVAILABLE',
        message: 'Chưa có kết quả chữa bài. Dữ liệu chữa bài chỉ mở sau khi bạn nộp bài.',
      })
    }
    return deepClone(result)
  },

  // ================= PHASE 2: FLASHCARDS & REVIEWS =================

  async listCards(activityId: string): Promise<Card[]> {
    await delay(120)
    maybeThrowNetworkOrForbidden(true)
    const db = getMockDb()
    return deepClone(db.decks[activityId] ?? [])
  },

  async personalCards(): Promise<Card[]> {
    await delay(100)
    maybeThrowNetworkOrForbidden(false)
    return deepClone(getMockDb().personalCards)
  },

  async addCard(input: PersonalCard): Promise<Card> {
    await delay(110)
    maybeThrowNetworkOrForbidden(false)
    const db = getMockDb()
    const card: Card = {
      id: crypto.randomUUID(),
      front: input.front.trim(),
      back: input.back.trim(),
      example: input.example?.trim() || undefined,
      audioId: input.audioId,
      imageId: input.imageId,
      dueAt: new Date(Date.now() + 86_400_000).toISOString(),
    }
    db.personalCards.unshift(card)
    persistMockDb()
    return deepClone(card)
  },

  async editCard(cardId: string, input: CardInput): Promise<Card> {
    await delay(100)
    const db = getMockDb()
    const idx = db.personalCards.findIndex((c) => c.id === cardId)
    if (idx === -1) throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy thẻ từ.' })
    db.personalCards[idx] = { ...db.personalCards[idx], ...input }
    persistMockDb()
    return deepClone(db.personalCards[idx])
  },

  async deleteCard(cardId: string): Promise<void> {
    await delay(90)
    const db = getMockDb()
    db.personalCards = db.personalCards.filter((c) => c.id !== cardId)
    persistMockDb()
  },

  async rateCard(cardId: string, input: ReviewInput): Promise<Review> {
    await delay(100)
    maybeThrowNetworkOrForbidden(false)
    const db = getMockDb()

    const offsetMsMap: Record<ReviewInput['rating'], number> = {
      again: 10 * 60_000, // 10 phút
      hard: 12 * 3600_000, // 12 giờ
      good: 3 * 86_400_000, // 3 ngày
      easy: 7 * 86_400_000, // 7 ngày
    }
    const nextDue = new Date(Date.now() + offsetMsMap[input.rating]).toISOString()

    // Find card title across decks or personal notebook
    let cardTitle = 'Thẻ từ vựng'
    for (const cards of Object.values(db.decks)) {
      const c = cards.find((x) => x.id === cardId)
      if (c) {
        c.dueAt = nextDue
        cardTitle = `${c.front} — ${c.back}`
        break
      }
    }
    const pCard = db.personalCards.find((x) => x.id === cardId)
    if (pCard) {
      pCard.dueAt = nextDue
      cardTitle = `${pCard.front} — ${pCard.back}`
    }

    const existing = db.reviews.find((r) => r.kind === 'card' && r.targetId === cardId)
    if (existing) {
      existing.dueAt = nextDue
      persistMockDb()
      return deepClone(existing)
    }

    const review: Review = {
      id: crypto.randomUUID(),
      kind: 'card',
      targetId: cardId,
      title: cardTitle,
      dueAt: nextDue,
    }
    db.reviews.unshift(review)
    persistMockDb()
    return deepClone(review)
  },

  async listReviews(): Promise<Review[]> {
    await delay(100)
    maybeThrowNetworkOrForbidden(false)
    return deepClone(getMockDb().reviews)
  },

  async rescheduleReview(reviewId: string, body: Schedule): Promise<Review> {
    await delay(100)
    const db = getMockDb()
    const item = db.reviews.find((r) => r.id === reviewId)
    if (!item) throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy lịch ôn tập.' })
    item.dueAt = body.dueAt
    persistMockDb()
    return deepClone(item)
  },

  // ================= PHASE 2: PLANNER & COURSE STATS =================

  async getPlanner(): Promise<Task[]> {
    await delay(110)
    maybeThrowNetworkOrForbidden(false)
    const db = getMockDb()
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const tasks: Task[] = []

    // Map each course's first lesson dynamically onto its Plan's weekdays & localTime
    const courseEntries = db.courses.map((course, idx) => {
      const outline = db.outlines[course.id]
      const firstLesson = outline?.chapters[0]?.lessons[0]
      return { course, firstLesson, fallbackOffset: idx }
    })

    for (const { course, firstLesson, fallbackOffset } of courseEntries) {
      if (!firstLesson) continue
      const lesson = db.lessons[firstLesson.id]
      if (!lesson) continue

      const plan = db.plans[course.id]
      if (plan && plan.weekdays.length > 0) {
        const [hh, mm] = plan.localTime.split(':').map((n) => Number(n) || 0)
        const planStart = new Date(`${plan.startDate}T00:00:00`)
        // Generate scheduled sessions within the next 7 days matching the plan's weekdays
        let scheduledCount = 0
        for (let offset = 0; offset < 7; offset++) {
          const candidate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset, hh, mm)
          if (candidate < planStart) continue
          const isoWeekday = candidate.getDay() === 0 ? 7 : candidate.getDay() // Mon=1..Sun=7
          if (plan.weekdays.includes(isoWeekday)) {
            tasks.push({
              courseId: course.id,
              lessonId: lesson.id,
              title: `${lesson.title}${scheduledCount > 0 ? ` (Ôn tập #${scheduledCount + 1})` : ''}`,
              scheduledAt: candidate.toISOString(),
              done: scheduledCount === 0 && lesson.progress.percent === 100,
            })
            scheduledCount += 1
            if (scheduledCount >= Math.max(1, Math.min(3, plan.lessonsPerDay + 1))) break
          }
        }
      } else if (fallbackOffset < 4) {
        // Default suggested slot for courses without a custom plan yet
        const scheduled = new Date(today.getFullYear(), today.getMonth(), today.getDate() + fallbackOffset, 20, 0)
        tasks.push({
          courseId: course.id,
          lessonId: lesson.id,
          title: lesson.title,
          scheduledAt: scheduled.toISOString(),
          done: lesson.progress.percent === 100,
        })
      }
    }

    return tasks.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
  },

  async courseStats(courseId: string, runId?: string): Promise<Stats> {
    await delay(140)
    maybeThrowNetworkOrForbidden(true)
    const db = getMockDb()
    const outline = db.outlines[courseId]
    if (!outline) throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy khóa học.' })

    const runs = db.runs[courseId] ?? []
    const matchedRun = runId ? runs.find((r) => r.id === runId) : runs[0]
    const isOlderRun = matchedRun && runs.length > 1 && matchedRun.id === runs[0].id

    const submittedResults = Object.values(db.results).filter((r) => r.attempt.id !== SAMPLE_SUBMITTED_ATTEMPT_ID)
    const latestScored = submittedResults.find((r) => r.scorePercent !== null)
    const accuracy = isOlderRun
      ? 72
      : latestScored?.scorePercent ?? (courseId === '00000000-0000-4000-8000-000000000500' ? 50 : null)

    const baseDate = Date.now()
    const series = Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(baseDate - (6 - i) * 86_400_000).toISOString().slice(0, 10)
      const secs = isOlderRun ? [900, 1500, 1800, 1200, 2100, 1600, 2400][i] : [600, 1200, 900, 1800, 1500, 2100, db.todayStudySeconds][i]
      return {
        day: d,
        seconds: secs,
        accuracy: accuracy !== null ? Math.min(100, Math.max(40, accuracy - 10 + i * 3)) : null,
      }
    })

    const reviewLessons = db.marks
      .filter((m) => m.kind === 'review' || m.kind === 'difficult')
      .map((m) => m.lessonId)

    const wrongQuestions = db.reviews
      .filter((r) => r.kind === 'question')
      .map((r) => r.title)

    const learnedCards = [
      ...(db.decks['00000000-0000-4000-8000-000000000603'] ?? []).map((c) => `${c.front} — ${c.back}`),
      ...db.personalCards.map((c) => `${c.front} — ${c.back}`),
    ]

    const suggestedCourses = db.courses
      .filter((c) => c.id !== courseId)
      .slice(0, 2)
      .map((c) => c.id)

    return {
      progress: matchedRun ? deepClone(matchedRun.progress) : deepClone(outline.course.progress),
      seconds: matchedRun ? matchedRun.seconds : db.todayStudySeconds,
      words: learnedCards.length,
      accuracy,
      series,
      reviewLessons: Array.from(new Set(reviewLessons)),
      wrongQuestions,
      learnedCards,
      entryScore: 450,
      finalScore: isOlderRun ? 580 : 640,
      suggestedCourses,
    }
  },

  // ================= PHASE 3: AUTH & PROFILE =================

  async login(input: Login): Promise<Profile> {
    await delay(180)
    if (!input.identifier.trim() || input.password.length < 4) {
      throw new ApiError(422, {
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập Email/Username và mật khẩu hợp lệ.',
        errors: [
          ...(!input.identifier.trim() ? [{ field: 'identifier', message: 'Không được bỏ trống.' }] : []),
          ...(input.password.length < 4 ? [{ field: 'password', message: 'Mật khẩu tối thiểu 4 ký tự.' }] : []),
        ],
      })
    }
    return getActiveMockProfile()
  },

  async register(input: Register): Promise<Profile> {
    await delay(200)
    const db = getMockDb()
    const invite = db.invites.find((inv) => inv.code.toLowerCase() === input.inviteCode.trim().toLowerCase())
    if (!invite || invite.disabled) {
      throw new ApiError(422, {
        code: 'INVALID_INVITE',
        message: 'Mã mời không tồn tại hoặc đã bị vô hiệu hóa.',
        errors: [{ field: 'inviteCode', message: 'Mã mời không hợp lệ (thử: 4SKILL-2026-FRIENDS).' }],
      })
    }
    if (invite.usedBy.length >= invite.maxUses) {
      throw new ApiError(409, { code: 'INVITE_EXHAUSTED', message: 'Mã mời đã hết lượt sử dụng.' })
    }
    invite.usedBy.push({
      id: crypto.randomUUID(),
      username: input.username,
      fullName: input.fullName,
    })
    db.profileOverride = {
      ...db.profileOverride,
      fullName: input.fullName,
      username: input.username,
      email: input.email,
      onboarding: 'pending',
    }
    persistMockDb()
    return getActiveMockProfile()
  },

  async logout(): Promise<void> {
    await delay(80)
  },

  async forgotPassword(_input: Forgot): Promise<void> {
    await delay(150)
  },

  async resetPassword(input: Reset): Promise<void> {
    await delay(150)
    if (!input.token.trim() || input.password.length < 6) {
      throw new ApiError(422, {
        code: 'VALIDATION_ERROR',
        message: 'Token đặt lại hoặc mật khẩu mới chưa hợp lệ.',
        errors: [{ field: 'password', message: 'Mật khẩu mới tối thiểu 6 ký tự.' }],
      })
    }
  },

  async changePassword(input: Change): Promise<void> {
    await delay(150)
    if (input.newPassword.length < 6) {
      throw new ApiError(422, {
        code: 'VALIDATION_ERROR',
        message: 'Mật khẩu mới tối thiểu 6 ký tự.',
        errors: [{ field: 'newPassword', message: 'Tối thiểu 6 ký tự.' }],
      })
    }
  },

  async updateProfile(input: ProfileInput): Promise<Profile> {
    await delay(140)
    const db = getMockDb()
    db.profileOverride = { ...db.profileOverride, ...deepClone(input) }
    persistMockDb()
    return getActiveMockProfile()
  },

  // ================= PHASE 3: AUTHORING (4-LEVEL TREE) =================

  async createCourse(input: CourseInput): Promise<Course> {
    await delay(150)
    const db = getMockDb()
    const profile = getActiveMockProfile()
    const id = crypto.randomUUID()
    const course: Course = {
      ...input,
      id,
      owner: { id: profile.id, username: profile.username, fullName: profile.fullName },
      visibility: 'private',
      permissions: ['viewer', 'editor', 'contributor', 'download', 'duplicate'],
      progress: { done: 0, total: 0, percent: null, firstCompletedAt: null },
      videoSeconds: null,
      favorite: false,
      archived: false,
    }
    db.courses.unshift(course)
    db.outlines[id] = { course: deepClone(course), chapters: [] }
    db.foldersByCourse[id] = []
    db.assetsByCourse[id] = []
    persistMockDb()
    return deepClone(course)
  },

  async editCourse(courseId: string, input: CourseInput): Promise<Course> {
    await delay(130)
    const db = getMockDb()
    const c = db.courses.find((x) => x.id === courseId)
    if (!c) throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy khóa học.' })
    Object.assign(c, input)
    if (db.outlines[courseId]) Object.assign(db.outlines[courseId].course, input)
    persistMockDb()
    return deepClone(c)
  },

  async deleteCourse(courseId: string): Promise<void> {
    await delay(120)
    const db = getMockDb()
    const course = db.courses.find((c) => c.id === courseId)
    if (!course) return
    db.courses = db.courses.filter((c) => c.id !== courseId)
    db.trash.unshift({
      id: course.id,
      name: course.title,
      kind: 'course',
      deletedAt: new Date().toISOString(),
      restoreUntil: new Date(Date.now() + 15 * 86_400_000).toISOString(),
      payload: deepClone({ course, outline: db.outlines[courseId] }),
    })
    persistMockDb()
  },

  async createChapter(courseId: string, input: ChapterInput): Promise<Chapter> {
    await delay(120)
    const db = getMockDb()
    const outline = db.outlines[courseId]
    if (!outline) throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy khóa học.' })
    const chapter: Chapter = { id: crypto.randomUUID(), title: input.title, lessons: [] }
    outline.chapters.push(chapter)
    persistMockDb()
    return deepClone(chapter)
  },

  async createLesson(chapterId: string, input: LessonInput): Promise<Lesson> {
    await delay(120)
    const db = getMockDb()
    let targetCourseId = ''
    let targetChapter: Chapter | undefined
    for (const [cid, outline] of Object.entries(db.outlines)) {
      const ch = outline.chapters.find((c) => c.id === chapterId)
      if (ch) {
        targetCourseId = cid
        targetChapter = ch
        break
      }
    }
    if (!targetChapter) throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy chương.' })
    const id = crypto.randomUUID()
    const lesson: Lesson = {
      ...input,
      id,
      chapterId,
      courseId: targetCourseId,
      runId: null,
      progress: { done: 0, total: 0, percent: null, firstCompletedAt: null },
      activities: [],
    }
    targetChapter.lessons.push({
      id,
      title: lesson.title,
      status: lesson.status,
      day: lesson.day,
      allowManual: lesson.allowManual,
      progress: deepClone(lesson.progress),
    })
    db.lessons[id] = lesson
    recalculateProgress(id)
    return deepClone(lesson)
  },

  async editLesson(lessonId: string, input: LessonInput): Promise<Lesson> {
    await delay(120)
    const db = getMockDb()
    const lesson = db.lessons[lessonId]
    if (!lesson) throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy bài học.' })
    if (input.status === 'published' && lesson.activities.length === 0) {
      throw new ApiError(422, {
        code: 'EMPTY_LESSON',
        message: 'Không thể xuất bản bài học trống (chưa có hoạt động nào).',
        errors: [{ field: 'status', message: 'Hãy thêm ít nhất 1 hoạt động trước khi xuất bản.' }],
      })
    }
    Object.assign(lesson, input)
    const outline = db.outlines[lesson.courseId]
    if (outline) {
      for (const ch of outline.chapters) {
        const ls = ch.lessons.find((x) => x.id === lessonId)
        if (ls) Object.assign(ls, input)
      }
    }
    recalculateProgress(lessonId)
    return deepClone(lesson)
  },

  async createActivity(lessonId: string, input: ActivityInput): Promise<Activity> {
    await delay(120)
    const db = getMockDb()
    const lesson = db.lessons[lessonId]
    if (!lesson) throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy bài học.' })
    const activity: Activity = {
      ...input,
      resources: materializeResources(input.resources),
      id: crypto.randomUUID(),
      completed: false,
      actualSeconds: 0,
      lastResourceId: null,
      resourceProgress: [],
      lastDeckScorePercent: null,
    }
    lesson.activities.push(activity)
    recalculateProgress(lessonId)
    return deepClone(activity)
  },

  async editActivity(activityId: string, input: ActivityInput): Promise<Activity> {
    await delay(120)
    const found = findActivityById(activityId)
    if (!found) throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy hoạt động.' })
    const { lesson, activity } = found
    const nextResources = materializeResources(input.resources, activity.resources)
    const validIds = new Set(nextResources.map((r) => r.resourceId))
    const nextProgress = (activity.resourceProgress ?? []).filter((rp) => validIds.has(rp.resourceId))
    const nextLastResourceId =
      activity.lastResourceId && validIds.has(activity.lastResourceId)
        ? activity.lastResourceId
        : pickLatestResourceId(nextProgress)

    Object.assign(activity, {
      ...input,
      resources: nextResources,
      resourceProgress: nextProgress,
      lastResourceId: nextLastResourceId,
    })
    if (input.minScorePercent === undefined) {
      delete activity.minScorePercent
    }
    recalculateProgress(lesson.id)
    return deepClone(activity)
  },

  async getAuthorPaper(activityId: string): Promise<Paper> {
    await delay(100)
    const db = getMockDb()
    return (
      deepClone(db.papers[activityId]) ?? {
        title: 'Đề luyện tập mới',
        durationSeconds: 900,
        questions: [],
      }
    )
  },

  async savePaper(activityId: string, input: Paper): Promise<Paper> {
    await delay(140)
    const db = getMockDb()
    const synced: Paper = {
      ...deepClone(input),
      questions: input.questions.map(syncPaperQuestionCompat),
    }
    db.papers[activityId] = synced
    persistMockDb()
    return deepClone(synced)
  },

  async saveDeck(activityId: string, input: Deck): Promise<Card[]> {
    await delay(140)
    const db = getMockDb()
    const cards: Card[] = input.cards.map((c) => ({
      ...c,
      id: crypto.randomUUID(),
    }))
    db.decks[activityId] = cards
    persistMockDb()
    return deepClone(cards)
  },

  // ================= PHASE 3: SHARING & DUPLICATE =================

  async setVisibility(courseId: string, body: Scope): Promise<Course> {
    await delay(120)
    const db = getMockDb()
    const course = db.courses.find((c) => c.id === courseId)
    if (!course) throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy khóa học.' })
    course.visibility = body.visibility
    if (db.outlines[courseId]) db.outlines[courseId].course.visibility = body.visibility
    persistMockDb()
    return applyCoursePersonaAndStress(course)
  },

  async listGrants(courseId: string): Promise<Grant[]> {
    await delay(100)
    return deepClone(getMockDb().grantsByCourse[courseId] ?? [])
  },

  async setGrant(courseId: string, body: GrantInput): Promise<Grant> {
    await delay(120)
    const db = getMockDb()
    if (!db.grantsByCourse[courseId]) db.grantsByCourse[courseId] = []
    const recipient = body.recipient.trim()
    if (!recipient) {
      throw new ApiError(422, {
        code: 'VALIDATION_ERROR',
        message: 'Nhập username hoặc email người nhận.',
        errors: [{ field: 'recipient', message: 'Không được bỏ trống.' }],
      })
    }
    const existing = db.grantsByCourse[courseId].find(
      (g) => g.user.username.toLowerCase() === recipient.toLowerCase(),
    )
    const perms = Array.from(new Set(['viewer', ...body.permissions])) as Grant['permissions']
    if (existing) {
      existing.permissions = perms
      persistMockDb()
      return deepClone(existing)
    }
    const grant: Grant = {
      user: {
        id: crypto.randomUUID(),
        username: recipient.includes('@') ? recipient.split('@')[0] : recipient,
        fullName: recipient.includes('@') ? recipient.split('@')[0] : recipient,
      },
      permissions: perms,
    }
    db.grantsByCourse[courseId].push(grant)
    persistMockDb()
    return deepClone(grant)
  },

  async revokeGrant(courseId: string, userId: string): Promise<void> {
    await delay(100)
    const db = getMockDb()
    db.grantsByCourse[courseId] = (db.grantsByCourse[courseId] ?? []).filter(
      (g) => g.user.id !== userId,
    )
    persistMockDb()
  },

  async duplicateCourse(courseId: string): Promise<Course> {
    await delay(180)
    const db = getMockDb()
    const profile = getActiveMockProfile()
    const srcOutline = db.outlines[courseId]
    if (!srcOutline) throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy khóa học.' })
    const copyId = crypto.randomUUID()
    const copyCourse: Course = {
      ...deepClone(srcOutline.course),
      id: copyId,
      title: `${srcOutline.course.title} (Bản sao)`,
      owner: { id: profile.id, username: profile.username, fullName: profile.fullName },
      visibility: 'private',
      permissions: ['viewer', 'editor', 'contributor', 'download', 'duplicate'],
      progress: { done: 0, total: srcOutline.course.progress.total, percent: 0, firstCompletedAt: null },
    }
    db.courses.unshift(copyCourse)
    db.outlines[copyId] = { course: deepClone(copyCourse), chapters: deepClone(srcOutline.chapters) }
    persistMockDb()
    return deepClone(copyCourse)
  },

  // ================= PHASE 3: STORAGE LIBRARY, UPLOAD & TRASH =================

  async browseLibrary(courseId: string, folderId?: string | null, q?: string): Promise<Library> {
    await delay(120)
    const db = getMockDb()
    const folders = (db.foldersByCourse[courseId] ?? []).filter((f) =>
      q ? f.name.toLowerCase().includes(q.toLowerCase()) : f.parentId === (folderId ?? null),
    )
    const files = (db.assetsByCourse[courseId] ?? []).filter((f) => {
      if (q) {
        const needle = q.toLowerCase()
        return (
          f.displayName.toLowerCase().includes(needle) ||
          f.originalName.toLowerCase().includes(needle) ||
          f.relativePath.toLowerCase().includes(needle)
        )
      }
      return f.folderId === (folderId ?? null)
    })
    return { folders: deepClone(folders), files: deepClone(files) }
  },

  async createFolder(courseId: string, input: FolderInput): Promise<Folder> {
    await delay(110)
    const db = getMockDb()
    if (!db.foldersByCourse[courseId]) db.foldersByCourse[courseId] = []
    const folder: Folder = { id: crypto.randomUUID(), name: input.name.trim(), parentId: input.parentId }
    db.foldersByCourse[courseId].push(folder)
    persistMockDb()
    return deepClone(folder)
  },

  async prepareUpload(courseId: string, input: UploadInput): Promise<Upload> {
    await delay(140)
    const db = getMockDb()
    const { personal, system } = db.usage
    if (personal.usedBytes + personal.reservedBytes + input.bytes > personal.limitBytes) {
      throw new ApiError(409, {
        code: 'QUOTA_EXCEEDED',
        message: `Hết hạn mức dung lượng cá nhân (1 GB). Đang dùng ${Math.round(personal.usedBytes / 1_000_000)} MB / 1000 MB — không đủ chỗ cho file ${Math.ceil(input.bytes / 1_000_000)} MB.`,
      })
    }
    if (system.usedBytes + system.reservedBytes + input.bytes > system.limitBytes) {
      throw new ApiError(409, {
        code: 'QUOTA_EXCEEDED',
        message: 'Hết hạn mức dung lượng toàn hệ thống (9 GB).',
      })
    }

    // Re-create subfolders if relativePath has nested folders (R15)
    let resolvedFolderId = input.folderId
    const parts = input.relativePath.split('/').filter(Boolean)
    if (parts.length > 1) {
      if (!db.foldersByCourse[courseId]) db.foldersByCourse[courseId] = []
      let parentId = input.folderId
      for (const dirName of parts.slice(0, -1)) {
        let existing = db.foldersByCourse[courseId].find(
          (f) => f.name === dirName && f.parentId === parentId,
        )
        if (!existing) {
          existing = { id: crypto.randomUUID(), name: dirName, parentId }
          db.foldersByCourse[courseId].push(existing)
        }
        parentId = existing.id
      }
      resolvedFolderId = parentId
    }

    const id = crypto.randomUUID()
    db.pendingUploads[id] = {
      courseId,
      folderId: resolvedFolderId,
      displayName: input.displayName,
      originalName: input.originalName,
      relativePath: input.relativePath,
      mimeType: input.mimeType,
      bytes: input.bytes,
    }
    db.usage.personal.reservedBytes += input.bytes
    persistMockDb()
    return {
      id,
      putUrl: `https://example.org/r2-course-upload/${id}`,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      contentType: input.mimeType,
    }
  },

  async editAsset(assetId: string, input: AssetInput): Promise<Asset> {
    await delay(100)
    const db = getMockDb()
    for (const assets of Object.values(db.assetsByCourse)) {
      const a = assets.find((x) => x.id === assetId)
      if (a) {
        a.displayName = input.displayName.trim()
        a.folderId = input.folderId
        persistMockDb()
        return deepClone(a)
      }
    }
    throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy tài liệu.' })
  },

  async deleteAsset(assetId: string): Promise<void> {
    await delay(110)
    const db = getMockDb()
    for (const [cid, assets] of Object.entries(db.assetsByCourse)) {
      const target = assets.find((x) => x.id === assetId)
      if (target) {
        db.assetsByCourse[cid] = assets.filter((x) => x.id !== assetId)
        db.trash.unshift({
          id: target.id,
          name: target.displayName,
          kind: 'asset',
          deletedAt: new Date().toISOString(),
          restoreUntil: new Date(Date.now() + 15 * 86_400_000).toISOString(),
          payload: { courseId: cid, asset: deepClone(target) },
        })
        persistMockDb()
        return
      }
    }
  },

  async listTrash(): Promise<TrashItem[]> {
    await delay(100)
    return deepClone(
      getMockDb().trash.map(({ id, name, kind, deletedAt, restoreUntil }) => ({
        id,
        name,
        kind,
        deletedAt,
        restoreUntil,
      })),
    )
  },

  async restoreItem(itemId: string): Promise<void> {
    await delay(120)
    const db = getMockDb()
    const idx = db.trash.findIndex((t) => t.id === itemId)
    if (idx === -1) throw new ApiError(410, { code: 'EXPIRED', message: 'Mục đã quá hạn khôi phục 15 ngày.' })
    const [item] = db.trash.splice(idx, 1)
    const payload = item.payload as { courseId?: string; asset?: Asset; course?: Course; outline?: Outline } | undefined
    if (item.kind === 'asset' && payload?.courseId && payload.asset) {
      if (!db.assetsByCourse[payload.courseId]) db.assetsByCourse[payload.courseId] = []
      db.assetsByCourse[payload.courseId].unshift(payload.asset)
    } else if (item.kind === 'course' && payload?.course) {
      db.courses.unshift(payload.course)
      if (payload.outline) db.outlines[payload.course.id] = payload.outline
    }
    persistMockDb()
  },

  // ================= PHASE 3: IMPORT PREVIEW & COMMIT =================

  async previewImport(courseId: string, input: ImportInput): Promise<Preview> {
    await delay(200)
    const db = getMockDb()
    const id = crypto.randomUUID()
    const rows =
      input.kind === 'youtubeList' || input.kind === 'playlist'
        ? (input.links ?? []).map((url, idx) => ({
            title: `Bài giảng YouTube #${idx + 1}`,
            url: url.trim(),
            error: url.includes('http') ? undefined : 'Liên kết không hợp lệ — cần bắt đầu bằng https://',
          }))
        : [
            {
              title: 'Câu 1 · Part 5 Grammar (trích từ PDF/CSV)',
              question: {
                type: 'single' as const,
                prompt: 'The meeting was postponed ___ next Thursday.',
                options: [
                  { key: 'A', text: 'until' },
                  { key: 'B', text: 'during' },
                ],
                resources: [],
                tags: ['part5'],
                answer: ['A'],
                explanation: 'postpone until + mốc thời gian.',
              },
            },
            {
              title: 'Dòng lỗi mẫu (thiếu đáp án chuẩn)',
              error: 'Thiếu cột đáp án hoặc liên kết — hãy sửa trực tiếp trước khi lưu.',
            },
          ]

    const preview: Preview = { id, state: 'ready', rows }
    db.imports[id] = { courseId, lessonId: input.lessonId, preview }
    persistMockDb()
    return deepClone(preview)
  },

  async getPreview(importId: string): Promise<Preview> {
    await delay(90)
    const entry = getMockDb().imports[importId]
    if (!entry) throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy bản xem trước.' })
    return deepClone(entry.preview)
  },

  async commitImport(importId: string, body: Commit): Promise<Activity[]> {
    await delay(160)
    const db = getMockDb()
    const entry = db.imports[importId]
    if (!entry) throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy phiên nhập liệu.' })
    const lesson = db.lessons[entry.lessonId]
    const created: Activity[] = []
    for (const row of body.rows) {
      if (row.error) continue
      const act: Activity = {
        id: crypto.randomUUID(),
        title: row.title,
        type: row.question ? 'ACT07' : 'ACT01',
        required: false,
        estimatedSeconds: 300,
        resources: row.url ? [{ kind: 'external', title: row.title, url: row.url }] : [],
        completed: false,
        actualSeconds: 0,
      }
      if (lesson) lesson.activities.push(act)
      created.push(act)
    }
    if (lesson) recalculateProgress(lesson.id)
    persistMockDb()
    return deepClone(created)
  },

  // ================= PHASE 3: ADMIN =================

  async listInvites(): Promise<Invite[]> {
    await delay(100)
    return deepClone(getMockDb().invites)
  },

  async createInvite(input: InviteInput): Promise<Invite> {
    await delay(130)
    const db = getMockDb()
    const suffix = Math.random().toString(36).slice(2, 7).toUpperCase()
    const code = `4SKILL-${suffix}`
    const invite: Invite = {
      id: crypto.randomUUID(),
      code,
      link: `${window.location.origin}/register?code=${code}`,
      maxUses: input.maxUses,
      expiresAt: input.expiresAt,
      disabled: false,
      usedBy: [],
    }
    db.invites.unshift(invite)
    persistMockDb()
    return deepClone(invite)
  },

  async disableInvite(inviteId: string): Promise<void> {
    await delay(100)
    const db = getMockDb()
    const inv = db.invites.find((i) => i.id === inviteId)
    if (inv) {
      inv.disabled = true
      persistMockDb()
    }
  },

  async listUsers(q?: string): Promise<AdminUser[]> {
    await delay(110)
    const list = getMockDb().adminUsers
    if (!q?.trim()) return deepClone(list)
    const needle = q.trim().toLowerCase()
    return deepClone(
      list.filter(
        (u) =>
          u.fullName.toLowerCase().includes(needle) ||
          u.username.toLowerCase().includes(needle) ||
          u.email.toLowerCase().includes(needle),
      ),
    )
  },

  async getUserStats(userId: string): Promise<AdminStats> {
    await delay(120)
    const db = getMockDb()
    return {
      seconds: userId === db.adminUsers[0]?.id ? db.todayStudySeconds + 5400 : 3200,
      courses: db.courses.slice(0, 3).map((c) => ({
        courseId: c.id,
        progress: deepClone(c.progress),
      })),
      attempts: deepClone(db.attemptSummaries),
    }
  },

  async inspectResource(userId: string, input: IncidentInput): Promise<Inspection> {
    await delay(160)
    if (!input.ticket.trim() || !input.reason.trim()) {
      throw new ApiError(422, {
        code: 'VALIDATION_ERROR',
        message: 'Bắt buộc nhập mã ticket và lý do xử lý sự cố (R34).',
        errors: [
          ...(!input.ticket.trim() ? [{ field: 'ticket', message: 'Thiếu mã ticket.' }] : []),
          ...(!input.reason.trim() ? [{ field: 'reason', message: 'Thiếu lý do mở nội dung riêng tư.' }] : []),
        ],
      })
    }
    const db = getMockDb()
    const profile = getActiveMockProfile()
    const incident: Incident = {
      ...input,
      id: crypto.randomUUID(),
      adminId: profile.id,
      subjectId: userId,
      openedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    }
    db.incidents.unshift(incident)
    persistMockDb()
    return {
      incident: deepClone(incident),
      body: `[Nhật ký sự cố ${incident.ticket}] Đã mở tạm thời nội dung loại "${input.kind}" (ID: ${input.resourceId}) để hỗ trợ kỹ thuật. Toàn bộ phiên truy cập đã được ghi nhật ký bảo mật theo R34.`,
    }
  },

  async listIncidents(): Promise<Incident[]> {
    await delay(100)
    return deepClone(getMockDb().incidents)
  },
}
