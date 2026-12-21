import rawFixtures from './fixtures.json'
import { ALL_WIDGETS } from '@/lib/format'
import type {
  Course,
  Lesson,
  Mark,
  Outline,
  Plan,
  Preferences,
  Profile,
  Run,
  Tile,
  Usage,
} from '@/api/types'
import { DEFAULT_MOCK_SCENARIOS, type MockScenarios } from './scenarios'

const STORAGE_KEY = '4sfl_mock_state_v1'
const SCENARIO_KEY = '4sfl_mock_scenarios_v1'

export const OWNER_USER_ID = '00000000-0000-4000-8000-000000000002'
export const VIEWER_USER_ID = '00000000-0000-4000-8000-000000000099'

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
  ]

  return {
    courses,
    outlines,
    lessons,
    dashboardBase,
    preferences: buildInitialPreferences(),
    plans: {},
    marks: defaultMarks,
    runs: {},
    usage,
    todayStudySeconds: 1380, // 23 phút mẫu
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
    // ignore storage errors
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
    // ignore quota errors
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
  }
}

