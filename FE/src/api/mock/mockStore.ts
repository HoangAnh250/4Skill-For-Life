import rawFixtures from './fixtures.json'
import { ALL_WIDGETS } from '@/lib/format'
import type {
  AdminUser,
  Asset,
  Attempt,
  AttemptSummary,
  Card,
  Course,
  Folder,
  Grant,
  Incident,
  Invite,
  Lesson,
  Mark,
  Outline,
  Paper,
  Plan,
  Preferences,
  Preview,
  Profile,
  Result,
  Review,
  Run,
  Tile,
  TrashItem,
  Usage,
} from '@/api/types'
import { DEFAULT_MOCK_SCENARIOS, type MockScenarios } from './scenarios'

const STORAGE_KEY = '4sfl_mock_state_v3'
const SCENARIO_KEY = '4sfl_mock_scenarios_v1'

export const OWNER_USER_ID = '00000000-0000-4000-8000-000000000002'
export const VIEWER_USER_ID = '00000000-0000-4000-8000-000000000099'
export const SAMPLE_SUBMITTED_ATTEMPT_ID = '00000000-0000-4000-8000-000000000599'

export interface MockDbState {
  courses: Course[]
  outlines: Record<string, Outline>
  lessons: Record<string, Lesson>
  dashboardBase: Tile[]
  preferences: Preferences
  plans: Record<string, Plan>
  marks: Mark[]
  runs: Record<string, Run[]>
  usage: Usage
  todayStudySeconds: number
  recentOpened: Array<{ title: string; detail: string; lessonId: string }>
  attempts: Record<string, Attempt>
  results: Record<string, Result>
  attemptSummaries: AttemptSummary[]
  decks: Record<string, Card[]>
  personalCards: Card[]
  reviews: Review[]
  pendingUploads: Record<
    string,
    {
      courseId: string | null
      folderId: string | null
      displayName: string
      originalName: string
      relativePath: string
      mimeType: string
      bytes: number
    }
  >
  privateAssets: Record<string, Asset>
  profileOverride: Partial<Profile>
  grantsByCourse: Record<string, Grant[]>
  foldersByCourse: Record<string, Folder[]>
  assetsByCourse: Record<string, Asset[]>
  trash: Array<TrashItem & { payload?: unknown }>
  imports: Record<string, { courseId: string; lessonId: string; preview: Preview }>
  papers: Record<string, Paper>
  invites: Invite[]
  adminUsers: AdminUser[]
  incidents: Incident[]
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function buildInitialPreferences(): Preferences {
  return {
    widgets: ALL_WIDGETS.map((w) => ({
      widget: w.id,
      visible: w.defaultVisible,
    })),
    sidebar: 'right',
    autoplay: false,
    autoNext: true,
    dayView: 'grid',
    splitPercent: 52,
  }
}

export function createInitialMockDb(): MockDbState {
  const courses = deepClone(rawFixtures.listCourses.available) as Course[]
  const outlines = deepClone(rawFixtures.getOutline) as Record<string, Outline>
  const lessons = deepClone(rawFixtures.getLesson) as Record<string, Lesson>
  const dashboardBase = deepClone(rawFixtures.getDashboard.returning) as Tile[]
  const usage = deepClone(rawFixtures.getUsage.nearLimit) as Usage

  const activeAttempt = deepClone(rawFixtures.getAttempt.active) as Attempt
  const submittedSample = deepClone(rawFixtures.getResult.submitted) as Result
  submittedSample.attempt.id = SAMPLE_SUBMITTED_ATTEMPT_ID

  const decks = deepClone(rawFixtures.listCards) as Record<string, Card[]>

  const now = Date.now()
  const dayMs = 86_400_000

  const defaultMarks: Mark[] = [
    {
      id: '00000000-0000-4000-8000-000000000901',
      kind: 'note',
      lessonId: '00000000-0000-4000-8000-000000000004',
      activityId: '00000000-0000-4000-8000-000000000006',
      page: 2,
      body: 'Lưu ý phân biệt thể khẳng định và phủ định của to be với chủ ngữ số ít / số nhiều.',
      labels: ['ngữ pháp', 'cần nhớ'],
    },
    {
      id: '00000000-0000-4000-8000-000000000902',
      kind: 'difficult',
      lessonId: '00000000-0000-4000-8000-000000000202',
      activityId: '00000000-0000-4000-8000-000000000203',
      resourceIndex: 3,
      startMs: 14000,
      body: 'Track 4 nói nối âm nhanh ở đáp án B, cần nghe lại chế độ 0.75x.',
      labels: ['listening', 'part 1'],
    },
    {
      id: '00000000-0000-4000-8000-000000000903',
      kind: 'review',
      lessonId: '00000000-0000-4000-8000-000000000502',
      activityId: '00000000-0000-4000-8000-000000000503',
      body: 'Cẩn thận bẫy giờ có mặt (8:45) vs giờ bắt đầu workshop (9:00) trong Part 7.',
      labels: ['part 7', 'bẫy đề'],
    },
  ]

  const defaultRuns: Record<string, Run[]> = {
    '00000000-0000-4000-8000-000000000001': [
      {
        id: '00000000-0000-4000-8000-000000000801',
        kind: 'course',
        targetId: '00000000-0000-4000-8000-000000000001',
        startedAt: new Date(now - 10 * dayMs).toISOString(),
        progress: { done: 1, total: 1, percent: 100, firstCompletedAt: new Date(now - 8 * dayMs).toISOString() },
        seconds: 2400,
      },
      {
        id: '00000000-0000-4000-8000-000000000802',
        kind: 'course',
        targetId: '00000000-0000-4000-8000-000000000001',
        startedAt: new Date(now - 2 * dayMs).toISOString(),
        progress: { done: 0, total: 1, percent: 0, firstCompletedAt: null },
        seconds: 960,
      },
    ],
    '00000000-0000-4000-8000-000000000500': [
      {
        id: '00000000-0000-4000-8000-000000000504',
        kind: 'course',
        targetId: '00000000-0000-4000-8000-000000000500',
        startedAt: '2026-12-21T03:00:00Z',
        progress: { done: 0, total: 1, percent: 0, firstCompletedAt: null },
        seconds: 1200,
      },
    ],
  }

  const defaultReviews: Review[] = [
    {
      id: '00000000-0000-4000-8000-000000000701',
      kind: 'card',
      targetId: '00000000-0000-4000-8000-000000000610',
      title: 'deadline — hạn chót',
      dueAt: new Date(now - 3600_000).toISOString(),
    },
    {
      id: '00000000-0000-4000-8000-000000000702',
      kind: 'card',
      targetId: '00000000-0000-4000-8000-000000000611',
      title: 'agenda — chương trình họp',
      dueAt: new Date(now + 2 * 3600_000).toISOString(),
    },
    {
      id: '00000000-0000-4000-8000-000000000703',
      kind: 'question',
      targetId: '00000000-0000-4000-8000-000000000510',
      title: 'Part 7 · When does the workshop start?',
      dueAt: new Date(now + dayMs).toISOString(),
    },
  ]

  const defaultPersonalCards: Card[] = [
    {
      id: '00000000-0000-4000-8000-000000000690',
      front: 'itinerary',
      back: 'lịch trình chuyến đi',
      example: 'Please review the travel itinerary before Friday.',
      dueAt: new Date(now + dayMs).toISOString(),
    },
  ]

  return {
    courses,
    outlines,
    lessons,
    dashboardBase,
    preferences: buildInitialPreferences(),
    plans: {
      '00000000-0000-4000-8000-000000000001': {
        courseId: '00000000-0000-4000-8000-000000000001',
        startDate: new Date().toISOString().slice(0, 10),
        lessonsPerDay: 1,
        weekdays: [1, 2, 3, 4, 5],
        localTime: '20:00',
        catchUp: true,
        finishDate: new Date(now + 7 * dayMs).toISOString().slice(0, 10),
      },
    },
    marks: defaultMarks,
    runs: defaultRuns,
    usage,
    todayStudySeconds: 1380,
    recentOpened: [
      {
        title: 'Day 01 · To be',
        detail: '48 ngày lấy gốc · Tài liệu Unit 1',
        lessonId: '00000000-0000-4000-8000-000000000004',
      },
      {
        title: 'Part 1 · Photos of People',
        detail: 'TOEIC Nghe – Đọc · 10 audio tracks',
        lessonId: '00000000-0000-4000-8000-000000000202',
      },
    ],
    attempts: {
      [activeAttempt.id]: activeAttempt,
      [SAMPLE_SUBMITTED_ATTEMPT_ID]: submittedSample.attempt,
    },
    results: {
      [SAMPLE_SUBMITTED_ATTEMPT_ID]: submittedSample,
    },
    attemptSummaries: [
      {
        id: activeAttempt.id,
        activityId: activeAttempt.activityId,
        title: 'Mini Test · Reading (Đang làm dở)',
        startedAt: activeAttempt.startedAt,
        state: 'active',
        scorePercent: null,
      },
      {
        id: SAMPLE_SUBMITTED_ATTEMPT_ID,
        activityId: submittedSample.attempt.activityId,
        title: 'Mini Test · Reading (Lượt mẫu đã nộp)',
        startedAt: submittedSample.attempt.startedAt,
        state: 'submitted',
        scorePercent: submittedSample.scorePercent,
      },
    ],
    decks,
    personalCards: defaultPersonalCards,
    reviews: defaultReviews,
    pendingUploads: {},
    privateAssets: {},
    profileOverride: {},
    grantsByCourse: {
      '00000000-0000-4000-8000-000000000001': [
        {
          user: { id: VIEWER_USER_ID, username: 'banhoc_lan', fullName: 'Lan Nguyễn' },
          permissions: ['viewer', 'download'],
        },
      ],
      '00000000-0000-4000-8000-000000000200': [
        {
          user: { id: OWNER_USER_ID, username: 'learner', fullName: 'Minh' },
          permissions: ['viewer', 'duplicate'],
        },
      ],
    },
    foldersByCourse: {
      '00000000-0000-4000-8000-000000000001': [
        { id: '00000000-0000-4000-8000-00000000f001', name: 'Day 01', parentId: null },
        { id: '00000000-0000-4000-8000-00000000f002', name: 'Day 02', parentId: null },
      ],
      '00000000-0000-4000-8000-000000000200': [
        { id: '00000000-0000-4000-8000-00000000f010', name: 'Part 1 - Audio', parentId: null },
      ],
    },
    assetsByCourse: {
      '00000000-0000-4000-8000-000000000001': [
        {
          id: '00000000-0000-4000-8000-000000000007',
          displayName: 'Tài liệu Unit 1 - Động từ to be',
          originalName: 'unit1.pdf',
          relativePath: 'Day 01/unit1.pdf',
          folderId: '00000000-0000-4000-8000-00000000f001',
          mimeType: 'application/pdf',
          bytes: 1_850_000,
          provider: 'drive',
          uploaderId: OWNER_USER_ID,
        },
        {
          id: '00000000-0000-4000-8000-000000000008',
          displayName: 'Đề thi online Unit 1',
          originalName: 'de_thi.pdf',
          relativePath: 'Day 01/de_thi.pdf',
          folderId: '00000000-0000-4000-8000-00000000f001',
          mimeType: 'application/pdf',
          bytes: 2_120_000,
          provider: 'r2',
          uploaderId: OWNER_USER_ID,
        },
        {
          id: '00000000-0000-4000-8000-000000000019',
          displayName: 'Đề thi Day 02 (trùng tên gốc de_thi.pdf)',
          originalName: 'de_thi.pdf',
          relativePath: 'Day 02/de_thi.pdf',
          folderId: '00000000-0000-4000-8000-00000000f002',
          mimeType: 'application/pdf',
          bytes: 1_420_000,
          provider: 'r2',
          uploaderId: OWNER_USER_ID,
        },
      ],
    },
    trash: [
      {
        id: '00000000-0000-4000-8000-00000000a001',
        name: 'Tài liệu nháp ngữ pháp cũ.pdf',
        kind: 'asset',
        deletedAt: new Date(now - 2 * dayMs).toISOString(),
        restoreUntil: new Date(now + 13 * dayMs).toISOString(),
      },
    ],
    imports: {},
    papers: {
      '00000000-0000-4000-8000-000000000503': {
        title: 'Mini Test · Reading',
        durationSeconds: 900,
        questions: [
          {
            type: 'single',
            prompt: 'When does the workshop start?',
            group: 'notice',
            part: 7,
            passage: 'The workshop starts at 9 am in Room 4. Arrive by 8:45.',
            options: [
              { key: 'A', text: '8:45 am' },
              { key: 'B', text: '9 am' },
            ],
            resources: [],
            tags: ['notice'],
            answer: ['B'],
            explanation: '8:45 là giờ có mặt. Buổi học bắt đầu lúc 9:00.',
          },
        ],
      },
    },
    invites: [
      {
        id: '00000000-0000-4000-8000-00000000c001',
        code: '4SKILL-2026-FRIENDS',
        link: 'https://4skill.local/register?code=4SKILL-2026-FRIENDS',
        maxUses: 10,
        expiresAt: new Date(now + 30 * dayMs).toISOString(),
        disabled: false,
        usedBy: [{ id: VIEWER_USER_ID, username: 'banhoc_lan', fullName: 'Lan Nguyễn' }],
      },
    ],
    adminUsers: [
      {
        id: OWNER_USER_ID,
        username: 'learner',
        fullName: 'Minh',
        email: 'minh@example.org',
        role: 'admin',
        storage: { usedBytes: 996_000_000, reservedBytes: 0, limitBytes: 1_000_000_000 },
        fileCount: 18,
        courseCount: 6,
      },
      {
        id: VIEWER_USER_ID,
        username: 'banhoc_lan',
        fullName: 'Lan Nguyễn',
        email: 'lan@example.org',
        role: 'user',
        storage: { usedBytes: 245_000_000, reservedBytes: 0, limitBytes: 1_000_000_000 },
        fileCount: 7,
        courseCount: 2,
      },
    ],
    incidents: [
      {
        id: '00000000-0000-4000-8000-00000000d001',
        adminId: OWNER_USER_ID,
        subjectId: VIEWER_USER_ID,
        resourceId: '00000000-0000-4000-8000-000000000901',
        kind: 'note',
        ticket: 'INC-2026-001',
        reason: 'Hỗ trợ kiểm tra lỗi không tải được ghi chú PDF',
        openedAt: new Date(now - 3 * dayMs).toISOString(),
        expiresAt: new Date(now - 2 * dayMs).toISOString(),
      },
    ],
  }
}

let cachedDb: MockDbState | null = null
let cachedScenarios: MockScenarios | null = null

export function getMockDb(): MockDbState {
  if (cachedDb) return cachedDb
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY)
    if (saved) {
      cachedDb = JSON.parse(saved) as MockDbState
      return cachedDb
    }
  } catch {
    // ignore
  }
  cachedDb = createInitialMockDb()
  persistMockDb()
  return cachedDb
}

export function persistMockDb(): void {
  if (!cachedDb) return
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(cachedDb))
  } catch {
    // ignore
  }
}

export function resetMockDb(): void {
  cachedDb = createInitialMockDb()
  persistMockDb()
}

export function getMockScenarios(): MockScenarios {
  if (cachedScenarios) return cachedScenarios
  try {
    const saved = sessionStorage.getItem(SCENARIO_KEY)
    if (saved) {
      cachedScenarios = { ...DEFAULT_MOCK_SCENARIOS, ...(JSON.parse(saved) as Partial<MockScenarios>) }
      return cachedScenarios
    }
  } catch {
    // ignore
  }
  cachedScenarios = { ...DEFAULT_MOCK_SCENARIOS }
  return cachedScenarios
}

export function updateMockScenarios(patch: Partial<MockScenarios>): MockScenarios {
  const next = { ...getMockScenarios(), ...patch }
  cachedScenarios = next
  try {
    sessionStorage.setItem(SCENARIO_KEY, JSON.stringify(next))
  } catch {
    // ignore
  }
  return next
}

export function getActiveMockProfile(): Profile {
  const { persona } = getMockScenarios()
  const override = getMockDb().profileOverride
  if (persona === 'viewer') {
    return {
      id: VIEWER_USER_ID,
      role: 'user',
      username: 'banhoc_lan',
      email: 'lan@example.org',
      fullName: 'Lan Nguyễn (Viewer)',
      level: 'Mất gốc → 550+',
      dailyMinutes: 45,
      dailyWords: 15,
      weak: ['listening', 'speaking'],
      priority: ['listening', 'reading'],
      weekdays: [1, 2, 3, 4, 5],
      timeZone: 'Asia/Ho_Chi_Minh',
      onboarding: 'done',
      scores: [
        { skill: 'listening', current: 240, target: 350 },
        { skill: 'reading', current: 210, target: 300 },
      ],
      ...override,
    }
  }
  return {
    id: OWNER_USER_ID,
    role: persona === 'admin' ? 'admin' : 'user',
    username: 'learner',
    email: 'minh@example.org',
    fullName: persona === 'admin' ? 'Minh (Admin)' : 'Minh',
    level: 'Cơ bản → 750+ TOEIC',
    dailyMinutes: 60,
    dailyWords: 20,
    weak: ['listening', 'writing'],
    priority: ['listening', 'reading'],
    weekdays: [1, 2, 3, 4, 5, 6],
    timeZone: 'Asia/Ho_Chi_Minh',
    onboarding: 'done',
    scores: [
      { skill: 'listening', current: 310, target: 425 },
      { skill: 'reading', current: 280, target: 375 },
      { skill: 'speaking', current: 110, target: 150 },
      { skill: 'writing', current: 110, target: 150 },
    ],
    ...override,
  }
}
