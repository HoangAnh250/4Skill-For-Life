import {
  ApiError,
  type Access,
  type AccessInput,
  type Activity,
  type Checkpoint,
  type Course,
  type Flags,
  type Lesson,
  type LessonAction,
  type ListCoursesParams,
  type Mark,
  type MarkInput,
  type Move,
  type Outline,
  type Plan,
  type PlanInput,
  type Preferences,
  type Profile,
  type Run,
  type RunInput,
  type Skill,
  type Tile,
  type Usage,
} from '@/api/types'
import {
  getActiveMockProfile,
  getMockDb,
  getMockScenarios,
  persistMockDb,
} from './mockStore'

const delay = (ms = 140) => new Promise((resolve) => setTimeout(resolve, ms))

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
    await delay(150)
    maybeThrowNetworkOrForbidden(false)
    const scenarios = getMockScenarios()
    if (scenarios.emptyDashboard) {
      return []
    }

    const db = getMockDb()
    const profile = getActiveMockProfile()
    const tiles: Tile[] = deepClone(db.dashboardBase)

    // Ensure W05 reflects latest lesson progress / title
    const w05 = tiles.find((t) => t.widget === 'W05')
    if (w05 && w05.items[0]?.targetId) {
      const targetLesson = db.lessons[w05.items[0].targetId]
      if (targetLesson) {
        w05.items[0].detail = `48 ngày lấy gốc · ${targetLesson.progress.done}/${targetLesson.progress.total} hoạt động`
      }
    }

    // Supplement remaining widgets from contract schema so Dashboard customization works seamlessly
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
            title: 'Ôn 3 thẻ Flashcard đến hạn',
            detail: 'Từ vựng Flashcard',
            target: 'lesson',
            targetId: '00000000-0000-4000-8000-000000000602',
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
        items: [{ title: 'Từ vựng đã học', value: 42, unit: 'từ trong tháng' }],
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
        items: [
          {
            title: 'Mini Test · Reading',
            detail: 'Đã nộp (mẫu minh họa)',
            value: 50,
            unit: '%',
            target: 'lesson',
            targetId: '00000000-0000-4000-8000-000000000502',
          },
        ],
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
          { title: 'Ôn Flashcard', detail: '3 thẻ đến hạn', target: 'lesson', targetId: '00000000-0000-4000-8000-000000000602' },
          { title: 'Luyện nghe Part 1', detail: '10 audio tracks + PDF', target: 'lesson', targetId: '00000000-0000-4000-8000-000000000202' },
          { title: 'Khám phá khóa học', detail: '6 khóa hiện có', target: 'course', targetId: '00000000-0000-4000-8000-000000000001' },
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
            target: 'lesson',
            targetId: '00000000-0000-4000-8000-000000000502',
          },
        ],
      },
      {
        widget: 'W20',
        items: db.marks.slice(0, 3).map((m) => ({
          title: m.body || m.quote || 'Đánh dấu bài học',
          detail: m.labels.join(', ') || m.kind,
          target: 'lesson',
          targetId: m.lessonId,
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
    await delay(140)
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
    await delay(140)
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
    await delay(140)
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
    await delay(150)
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

    // Attach runId to lessons in this course
    for (const lesson of Object.values(db.lessons)) {
      if (lesson.courseId === courseId && !lesson.runId) {
        lesson.runId = runId
      }
    }
    persistMockDb()
    return deepClone(run)
  },

  async requestAccess(assetId: string, input: AccessInput): Promise<Access> {
    await delay(110)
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

  async saveProgress(activityId: string, checkpoint: Checkpoint): Promise<Activity> {
    await delay(110)
    maybeThrowNetworkOrForbidden(true)
    const db = getMockDb()

    let foundLesson: Lesson | undefined
    let foundActivity: Activity | undefined
    for (const lesson of Object.values(db.lessons)) {
      const act = lesson.activities.find((a) => a.id === activityId)
      if (act) {
        foundLesson = lesson
        foundActivity = act
        break
      }
    }

    if (!foundLesson || !foundActivity) {
      throw new ApiError(404, { code: 'NOT_FOUND', message: 'Không tìm thấy hoạt động.' })
    }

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
}

