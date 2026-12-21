import {
  ApiError,
  type Access,
  type AccessInput,
  type Activity,
  type Answers,
  type Asset,
  type Attempt,
  type AttemptSummary,
  type Card,
  type CardInput,
  type Checkpoint,
  type Course,
  type Feedback,
  type Flags,
  type Lesson,
  type LessonAction,
  type ListCoursesParams,
  type Mark,
  type MarkInput,
  type Move,
  type Outline,
  type PersonalCard,
  type Plan,
  type PlanInput,
  type Preferences,
  type Profile,
  type Question,
  type Result,
  type Review,
  type ReviewInput,
  type Run,
  type RunInput,
  type Schedule,
  type Skill,
  type Start,
  type Stats,
  type Task,
  type Tile,
  type Upload,
  type UploadInput,
  type Usage,
} from '@/api/types'
import {
  getActiveMockProfile,
  getMockDb,
  getMockScenarios,
  persistMockDb,
  SAMPLE_SUBMITTED_ATTEMPT_ID,
} from './mockStore'

const delay = (ms = 130) => new Promise((resolve) => setTimeout(resolve, ms))

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T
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
}

function buildQuestionsForActivity(activity: Activity): Question[] {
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
    return applyLessonStress(lesson)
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
      displayName: input.displayName,
      originalName: input.originalName,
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
      folderId: null,
      originalName: pending?.originalName ?? 'recording.webm',
      relativePath: pending?.originalName ?? 'recording.webm',
      mimeType: pending?.mimeType ?? 'audio/webm',
      bytes,
      provider: 'r2',
      uploaderId: profile.id,
    }
    db.privateAssets[uploadId] = asset
    delete db.pendingUploads[uploadId]
    persistMockDb()
    return deepClone(asset)
  },

  async saveProgress(activityId: string, checkpoint: Checkpoint): Promise<Activity> {
    await delay(110)
    maybeThrowNetworkOrForbidden(true)
    const db = getMockDb()
    const found = findActivityById(activityId)
    if (!found) {
      throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy hoạt động.' })
    }
    const { lesson: foundLesson, activity: foundActivity } = found

    const delta = Math.min(120, Math.max(0, checkpoint.elapsedSeconds))
    foundActivity.actualSeconds += delta
    db.todayStudySeconds += delta
    if (checkpoint.positionMs !== undefined) foundActivity.positionMs = checkpoint.positionMs
    if (checkpoint.page !== undefined) foundActivity.page = checkpoint.page

    if (checkpoint.action === 'complete') {
      foundActivity.completed = true
    } else if (checkpoint.action === 'reopen') {
      foundActivity.completed = false
    }

    if (!foundLesson.runId) {
      foundLesson.runId = checkpoint.runId
    }

    recalculateProgress(foundLesson.id)
    return deepClone(foundActivity)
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
    const targetCompleted = body.action === 'complete'
    for (const act of lesson.activities) {
      if (act.required || targetCompleted === false) {
        act.completed = targetCompleted
      }
    }
    if (!lesson.runId) lesson.runId = body.runId
    recalculateProgress(lesson.id)
    return applyLessonStress(lesson)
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
}
