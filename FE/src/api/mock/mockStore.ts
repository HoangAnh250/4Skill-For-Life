import rawFixtures from './fixtures.json'
import { ALL_WIDGETS } from '@/lib/format'
import type {
  Activity,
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

const STORAGE_KEY = '4sfl_mock_state_v8'
const SCENARIO_KEY = '4sfl_mock_scenarios_v1'

export const OWNER_USER_ID = '00000000-0000-4000-8000-000000000002'
export const VIEWER_USER_ID = '00000000-0000-4000-8000-000000000099'
export const SAMPLE_SUBMITTED_ATTEMPT_ID = '00000000-0000-4000-8000-000000000599'
export const FULL_ETS_DEMO_ACTIVITY_ID = '00000000-0000-4000-8000-000000000550'
export const FULL_ETS_DEMO_LESSON_ID = '00000000-0000-4000-8000-000000000551'
export const FULL_ETS_DEMO_ATTEMPT_ID = '00000000-0000-4000-8000-000000000555'
export const READING_P56_LESSON_ID = '00000000-0000-4000-8000-000000000230'
export const READING_P56_QUIZ_ID = '00000000-0000-4000-8000-000000000232'
export const READING_P7_LESSON_ID = '00000000-0000-4000-8000-000000000240'
export const READING_P7_EXAM_ID = '00000000-0000-4000-8000-000000000242'
export const SW_WRITING_LESSON_ID = '00000000-0000-4000-8000-000000000420'
export const SW_EXAM_LESSON_ID = '00000000-0000-4000-8000-000000000430'
export const SW_EXAM_ACTIVITY_ID = '00000000-0000-4000-8000-000000000431'
export const SW_EXAM_ATTEMPT_ID = '00000000-0000-4000-8000-000000000435'
export const VOCAB_DAY02_LESSON_ID = '00000000-0000-4000-8000-000000000620'
export const VOCAB_DAY02_DECK_ID = '00000000-0000-4000-8000-000000000621'
export const VOCAB_DAY03_LESSON_ID = '00000000-0000-4000-8000-000000000630'
export const VOCAB_DAY03_DECK_ID = '00000000-0000-4000-8000-000000000631'
export const VOCAB_DAY04_LESSON_ID = '00000000-0000-4000-8000-000000000640'
export const VOCAB_DAY04_DECK_ID = '00000000-0000-4000-8000-000000000641'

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
  processedEvents: Record<string, Activity>
}

function makeDeterministicUuid(seedHex: string, index: number): string {
  const tail = index.toString(16).padStart(12, '0').slice(-12)
  const mid = seedHex.replace(/[^0-9a-f]/gi, '').padStart(4, '9').slice(0, 4).toLowerCase()
  return `00000000-0000-4000-9${mid.slice(1, 4)}-${tail}`
}

function assignStableResourceIds(lessons: Record<string, Lesson>): void {
  let seq = 1
  for (const lesson of Object.values(lessons)) {
    for (const act of lesson.activities) {
      act.resources = (act.resources ?? []).map((res) => {
        const rid = res.resourceId ?? makeDeterministicUuid(act.id.slice(-4), seq++)
        return { ...res, resourceId: rid }
      })
      if (act.lastResourceId === undefined) act.lastResourceId = null
      if (!act.resourceProgress) act.resourceProgress = []
      if (act.lastDeckScorePercent === undefined) act.lastDeckScorePercent = null
    }
  }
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

  // Add Reading Chapter (Part 5–6 & Part 7) inside "TOEIC Nghe – Đọc" so learners can test Reading lessons directly
  const toeicLrCourseId = '00000000-0000-4000-8000-000000000200'
  const readingChapterId = '00000000-0000-4000-8000-000000000229'
  if (outlines[toeicLrCourseId]) {
    outlines[toeicLrCourseId].chapters.push({
      id: readingChapterId,
      title: 'Reading · Part 5, 6 & 7',
      lessons: [
        {
          id: READING_P56_LESSON_ID,
          title: 'Part 5 & 6 · Ngữ pháp câu đơn & Điền đoạn văn',
          status: 'published',
          allowManual: true,
          progress: { done: 0, total: 2, percent: 0, firstCompletedAt: null },
        },
        {
          id: READING_P7_LESSON_ID,
          title: 'Part 7 · Đọc hiểu đoạn đơn & đoạn đôi',
          status: 'published',
          allowManual: true,
          progress: { done: 0, total: 2, percent: 0, firstCompletedAt: null },
        },
      ],
    })
    const totalLrLessons = outlines[toeicLrCourseId].chapters.reduce((sum, ch) => sum + ch.lessons.length, 0)
    outlines[toeicLrCourseId].course.progress.total = totalLrLessons
    const listLr = courses.find((c) => c.id === toeicLrCourseId)
    if (listLr) listLr.progress.total = totalLrLessons
  }

  lessons[READING_P56_LESSON_ID] = {
    id: READING_P56_LESSON_ID,
    title: 'Part 5 & 6 · Ngữ pháp câu đơn & Điền đoạn văn',
    status: 'published',
    allowManual: true,
    progress: { done: 0, total: 2, percent: 0, firstCompletedAt: null },
    courseId: toeicLrCourseId,
    chapterId: readingChapterId,
    runId: null,
    activities: [
      {
        id: '00000000-0000-4000-8000-000000000231',
        type: 'ACT03',
        title: 'Tài liệu & Đề PDF Part 5–6',
        required: true,
        estimatedSeconds: 420,
        resources: [
          {
            kind: 'pdf',
            title: 'Lý thuyết Từ loại & Giới từ Part 5',
            assetId: '00000000-0000-4000-8000-000000000235',
          },
          {
            kind: 'pdf',
            title: 'Đề luyện tập Part 5–6 (Số 01)',
            assetId: '00000000-0000-4000-8000-000000000236',
          },
          {
            kind: 'pdf',
            title: 'Đáp án & Giải thích Part 5–6',
            assetId: '00000000-0000-4000-8000-000000000237',
          },
        ],
        completed: false,
        actualSeconds: 0,
      },
      {
        id: READING_P56_QUIZ_ID,
        type: 'ACT07',
        title: 'Luyện tập tương tác · Part 5 & Part 6 (4 câu mẫu)',
        required: true,
        estimatedSeconds: 300,
        resources: [],
        completed: false,
        actualSeconds: 0,
      },
    ],
  }

  lessons[READING_P7_LESSON_ID] = {
    id: READING_P7_LESSON_ID,
    title: 'Part 7 · Đọc hiểu đoạn đơn & đoạn đôi',
    status: 'published',
    allowManual: true,
    progress: { done: 0, total: 2, percent: 0, firstCompletedAt: null },
    courseId: toeicLrCourseId,
    chapterId: readingChapterId,
    runId: null,
    activities: [
      {
        id: '00000000-0000-4000-8000-000000000241',
        type: 'ACT03',
        title: 'Tài liệu chiến thuật Đọc hiểu Part 7',
        required: false,
        estimatedSeconds: 360,
        resources: [
          {
            kind: 'pdf',
            title: 'Kỹ thuật Skimming & Scanning Part 7',
            assetId: '00000000-0000-4000-8000-000000000245',
          },
          {
            kind: 'pdf',
            title: 'Đáp án phân tích bẫy Part 7',
            assetId: '00000000-0000-4000-8000-000000000246',
          },
        ],
        completed: false,
        actualSeconds: 0,
      },
      {
        id: READING_P7_EXAM_ID,
        type: 'ACT14',
        title: 'Bài đọc tương tác · Part 7 Đoạn đôi (Notice + Email)',
        required: true,
        estimatedSeconds: 480,
        resources: [],
        completed: false,
        actualSeconds: 0,
      },
    ],
  }

  // Enrich "TOEIC Nói – Viết" (0400) with PDF reference for Split View + Writing Chapter + Full Speaking & Writing ETS Exam
  const swCourseId = '00000000-0000-4000-8000-000000000400'
  const swLesson1 = lessons['00000000-0000-4000-8000-000000000402']
  if (swLesson1) {
    swLesson1.activities.push({
      id: '00000000-0000-4000-8000-000000000405',
      type: 'ACT03',
      title: 'Tài liệu PDF · Describe a Picture Techniques',
      required: false,
      estimatedSeconds: 300,
      resources: [
        {
          kind: 'pdf',
          title: 'Describe a Picture Techniques (Full PDF)',
          assetId: '00000000-0000-4000-8000-000000000415',
        },
      ],
      completed: false,
      actualSeconds: 0,
    })
    swLesson1.progress.total = swLesson1.activities.length
  }

  if (outlines[swCourseId]) {
    if (outlines[swCourseId].chapters[0]?.lessons[0]) {
      outlines[swCourseId].chapters[0].lessons[0].progress.total = swLesson1?.activities.length ?? 3
    }
    outlines[swCourseId].chapters.push(
      {
        id: '00000000-0000-4000-8000-000000000419',
        title: 'Writing · Email & Opinion Essay',
        lessons: [
          {
            id: SW_WRITING_LESSON_ID,
            title: 'Questions 6–8 · Trả lời Email & Viết luận quan điểm',
            status: 'published',
            allowManual: true,
            progress: { done: 0, total: 2, percent: 0, firstCompletedAt: null },
          },
        ],
      },
      {
        id: '00000000-0000-4000-8000-000000000429',
        title: 'Đề thi thử · TOEIC Speaking & Writing (ETS)',
        lessons: [
          {
            id: SW_EXAM_LESSON_ID,
            title: 'Đề thi mẫu TOEIC Nói – Viết (5 câu chuẩn ETS)',
            status: 'published',
            allowManual: false,
            progress: { done: 0, total: 1, percent: 0, firstCompletedAt: null },
          },
        ],
      },
    )
    const totalSwLessons = outlines[swCourseId].chapters.reduce((sum, ch) => sum + ch.lessons.length, 0)
    outlines[swCourseId].course.progress.total = totalSwLessons
    const listSw = courses.find((c) => c.id === swCourseId)
    if (listSw) listSw.progress.total = totalSwLessons
  }

  lessons[SW_WRITING_LESSON_ID] = {
    id: SW_WRITING_LESSON_ID,
    title: 'Questions 6–8 · Trả lời Email & Viết luận quan điểm',
    status: 'published',
    allowManual: true,
    progress: { done: 0, total: 2, percent: 0, firstCompletedAt: null },
    courseId: swCourseId,
    chapterId: '00000000-0000-4000-8000-000000000419',
    runId: null,
    activities: [
      {
        id: '00000000-0000-4000-8000-000000000421',
        type: 'ACT03',
        title: 'Tài liệu FULL · Respond to a Written Request (Q6–7)',
        required: false,
        estimatedSeconds: 360,
        resources: [
          {
            kind: 'pdf',
            title: 'Bản FULL tài liệu Questions 6–7 · Email Request',
            assetId: '00000000-0000-4000-8000-000000000425',
          },
        ],
        completed: false,
        actualSeconds: 0,
      },
      {
        id: '00000000-0000-4000-8000-000000000422',
        type: 'ACT12',
        title: 'Thực hành viết · Opinion Essay (Q8 · 30 phút)',
        required: true,
        estimatedSeconds: 1800,
        resources: [],
        completed: false,
        actualSeconds: 0,
        text: 'Some companies allow employees to work from home two days a week. Do you agree or disagree that remote work increases overall productivity? Support your opinion with specific reasons and examples.',
      },
    ],
  }

  lessons[SW_EXAM_LESSON_ID] = {
    id: SW_EXAM_LESSON_ID,
    title: 'Đề thi mẫu TOEIC Nói – Viết (5 câu chuẩn ETS)',
    status: 'published',
    allowManual: false,
    progress: { done: 0, total: 1, percent: 0, firstCompletedAt: null },
    courseId: swCourseId,
    chapterId: '00000000-0000-4000-8000-000000000429',
    runId: null,
    activities: [
      {
        id: SW_EXAM_ACTIVITY_ID,
        type: 'ACT14',
        title: 'Đề thi mẫu TOEIC Speaking & Writing (ETS Format · 5 câu)',
        required: true,
        estimatedSeconds: 1800,
        resources: [],
        completed: false,
        actualSeconds: 0,
      },
    ],
  }

  const swExamAttempt: Attempt = {
    id: SW_EXAM_ATTEMPT_ID,
    activityId: SW_EXAM_ACTIVITY_ID,
    runId: '00000000-0000-4000-8000-000000000434',
    startedAt: new Date().toISOString(),
    deadline: new Date(Date.now() + 45 * 60_000).toISOString(),
    state: 'active',
    answers: [],
    questions: [
      {
        id: '00000000-0000-4000-8000-000000004101',
        type: 'speaking',
        prompt: 'Speaking Q1 · Read a Text Aloud (Chuẩn bị 45s · Đọc 45s): Đọc to đoạn thông báo bên trái rõ phát âm và ngữ điệu.',
        passage: 'Welcome to the Downtown Science Museum! Today, our special robotics exhibition opens at 10:30 A.M. on the third floor. Please remember that flash photography is not permitted inside the main gallery.',
        prepSeconds: 45,
        responseSeconds: 45,
        resources: [],
        tags: ['speaking', 'q1-2', 'prep:45', 'resp:45'],
      },
      {
        id: '00000000-0000-4000-8000-000000004102',
        type: 'speaking',
        prompt: 'Speaking Q3 · Describe a Picture (Chuẩn bị 45s · Nói 30s): Mô tả chi tiết khung cảnh bức ảnh bên trái.',
        passage: 'Gợi ý mô tả tranh:\n• Tổng quan: Một nhà ga tàu điện đông đúc vào giờ cao điểm.\n• Trung tâm: Hành khách mang vali đang xem bảng lịch tàu chạy.\n• Hậu cảnh: Nhân viên mặc đồng phục đang hỗ trợ khách gần cổng soát vé.',
        prepSeconds: 45,
        responseSeconds: 30,
        resources: [
          {
            kind: 'image',
            title: 'Ảnh mô tả Q3 · A busy train station during rush hour',
            assetId: '00000000-0000-4000-8000-000000004901',
            resourceId: '00000000-0000-4000-9401-000000004901',
          },
        ],
        tags: ['speaking', 'q3-4', 'prep:45', 'resp:30'],
      },
      {
        id: '00000000-0000-4000-8000-000000004103',
        type: 'speaking',
        prompt: 'Speaking Q11 · Express an Opinion (Chuẩn bị 45s · Nói 60s): Do you prefer working in a large international corporation or a small startup? Give specific reasons.',
        prepSeconds: 45,
        responseSeconds: 60,
        resources: [],
        tags: ['speaking', 'q11', 'prep:45', 'resp:60'],
      },
      {
        id: '00000000-0000-4000-8000-000000004104',
        type: 'writing',
        prompt: 'Writing Q1 · Write a Sentence Based on a Picture (8 phút cho 5 câu): Viết 1 câu hoàn chỉnh đúng ngữ pháp sử dụng cả 2 từ khóa: "laptop" và "review".',
        passage: 'Từ khóa bắt buộc: laptop / review\n(Bạn có thể chia thì hoặc thay đổi thứ tự hai từ khóa này.)',
        minWords: 10,
        resources: [
          {
            kind: 'image',
            title: 'Ảnh Writing Q1 · Two colleagues reviewing slides on a laptop',
            assetId: '00000000-0000-4000-8000-000000004902',
            resourceId: '00000000-0000-4000-9402-000000004902',
          },
        ],
        tags: ['writing', 'q1-5', 'minWords:10'],
      },
      {
        id: '00000000-0000-4000-8000-000000004105',
        type: 'writing',
        prompt: 'Writing Q6 · Respond to a Written Request (10 phút): Trả lời email khách hàng bên trái — xác nhận đổi lịch và đề xuất 2 khung giờ phù hợp.',
        passage: 'From: Hannah Kim <hannah.kim@clientcorp.com>\nTo: Project Team\nSubject: Rescheduling Friday Meeting\n\nHello,\nI am sorry for the short notice, but I have an urgent flight on Friday morning and cannot attend our 10:00 AM review meeting. Could we move it to early next week? Please suggest two available time slots and let me know if we need to prepare any extra documents.\nBest regards,\nHannah',
        minWords: 80,
        resources: [],
        tags: ['writing', 'q6-7', 'minWords:80'],
      },
    ],
  }

  // Add a multi-part ETS Demo lesson (Part 1, 2, 3, 5, 6, 7) inside "Luyện đề" so all TOEIC Part layouts can be tested live
  const examCourseId = '00000000-0000-4000-8000-000000000500'
  const examChapter = outlines[examCourseId]?.chapters[0]
  if (examChapter) {
    examChapter.lessons.push({
      id: FULL_ETS_DEMO_LESSON_ID,
      title: 'Mini Test Chuẩn ETS (Part 1, 2, 3, 5, 6, 7)',
      status: 'published',
      allowManual: false,
      progress: { done: 0, total: 1, percent: 0, firstCompletedAt: null },
    })
    outlines[examCourseId].course.progress.total = examChapter.lessons.length
    const listExamCourse = courses.find((c) => c.id === examCourseId)
    if (listExamCourse) listExamCourse.progress.total = examChapter.lessons.length
  }

  lessons[FULL_ETS_DEMO_LESSON_ID] = {
    id: FULL_ETS_DEMO_LESSON_ID,
    title: 'Mini Test Chuẩn ETS (Part 1, 2, 3, 5, 6, 7)',
    status: 'published',
    allowManual: false,
    progress: { done: 0, total: 1, percent: 0, firstCompletedAt: null },
    courseId: examCourseId,
    chapterId: '00000000-0000-4000-8000-000000000501',
    runId: '00000000-0000-4000-8000-000000000504',
    activities: [
      {
        id: FULL_ETS_DEMO_ACTIVITY_ID,
        type: 'ACT14',
        title: 'Mini Test Chuẩn ETS · Listening & Reading (10 câu mẫu đủ Part)',
        required: true,
        estimatedSeconds: 900,
        resources: [],
        completed: false,
        actualSeconds: 0,
      },
    ],
  }

  const etsDemoAttempt: Attempt = {
    id: FULL_ETS_DEMO_ATTEMPT_ID,
    activityId: FULL_ETS_DEMO_ACTIVITY_ID,
    runId: '00000000-0000-4000-8000-000000000504',
    startedAt: new Date().toISOString(),
    deadline: new Date(Date.now() + 25 * 60_000).toISOString(),
    state: 'active',
    answers: [],
    questions: [
      // PART 1: 1 Photograph + 1 Audio -> 1 Question (4 options A-D, audio-only like ETS)
      {
        id: '00000000-0000-4000-8000-000000005101',
        type: 'single',
        part: 1,
        prompt: 'Nghe 4 câu mô tả (A–D) và chọn câu mô tả đúng nhất bức ảnh.',
        options: [
          { key: 'A', text: 'Lựa chọn A (nghe trong audio)' },
          { key: 'B', text: 'Lựa chọn B (nghe trong audio)' },
          { key: 'C', text: 'Lựa chọn C (nghe trong audio)' },
          { key: 'D', text: 'Lựa chọn D (nghe trong audio)' },
        ],
        resources: [
          {
            kind: 'image',
            title: 'Ảnh văn phòng — Nhân viên đang trao đổi bên bàn họp',
            assetId: '00000000-0000-4000-8000-000000005901',
          },
          {
            kind: 'audio',
            title: 'Part 1 · Question 1 Audio',
            assetId: '00000000-0000-4000-8000-000000005902',
            durationSeconds: 28,
          },
        ],
        tags: ['part1', 'photographs'],
      },
      // PART 2: Audio-only -> 1 Question, ONLY 3 OPTIONS (A-C)!
      {
        id: '00000000-0000-4000-8000-000000005102',
        type: 'single',
        part: 2,
        prompt: 'Nghe câu hỏi và 3 câu trả lời (A, B, C), chọn câu đáp phù hợp nhất.',
        options: [
          { key: 'A', text: 'Đáp án A (nghe trong audio)' },
          { key: 'B', text: 'Đáp án B (nghe trong audio)' },
          { key: 'C', text: 'Đáp án C (nghe trong audio)' },
        ],
        resources: [
          {
            kind: 'audio',
            title: 'Part 2 · Question 2 Audio',
            assetId: '00000000-0000-4000-8000-000000005903',
            durationSeconds: 18,
          },
        ],
        tags: ['part2', 'question-response'],
      },
      // PART 3: 1 Conversation Audio + Graphic -> 3 Questions in same group!
      {
        id: '00000000-0000-4000-8000-000000005103',
        type: 'single',
        part: 3,
        group: 'p3-conv-1',
        passage: 'Lịch phòng họp (Graphic kèm hội thoại):\n• Room A (Tầng 2): 09:00 – 10:30 · Marketing\n• Room B (Tầng 3): 11:00 – 12:00 · Product Review\n• Room C (Tầng 4): 14:00 – 15:30 · Client Briefing',
        prompt: 'Why is the woman calling the facilities office?',
        options: [
          { key: 'A', text: 'To cancel a catering order' },
          { key: 'B', text: 'To reserve a larger conference room' },
          { key: 'C', text: 'To request a replacement projector' },
          { key: 'D', text: 'To confirm a visitor parking pass' },
        ],
        resources: [
          {
            kind: 'audio',
            title: 'Part 3 · Conversation 1 (Q3–Q5)',
            assetId: '00000000-0000-4000-8000-000000005904',
            durationSeconds: 56,
          },
        ],
        tags: ['part3', 'conversation', 'graphic'],
      },
      {
        id: '00000000-0000-4000-8000-000000005104',
        type: 'single',
        part: 3,
        group: 'p3-conv-1',
        passage: 'Lịch phòng họp (Graphic kèm hội thoại):\n• Room A (Tầng 2): 09:00 – 10:30 · Marketing\n• Room B (Tầng 3): 11:00 – 12:00 · Product Review\n• Room C (Tầng 4): 14:00 – 15:30 · Client Briefing',
        prompt: 'Look at the graphic. Which room will the speakers use?',
        options: [
          { key: 'A', text: 'Room A' },
          { key: 'B', text: 'Room B' },
          { key: 'C', text: 'Room C' },
          { key: 'D', text: 'Main Auditorium' },
        ],
        resources: [
          {
            kind: 'audio',
            title: 'Part 3 · Conversation 1 (Q3–Q5)',
            assetId: '00000000-0000-4000-8000-000000005904',
            durationSeconds: 56,
          },
        ],
        tags: ['part3', 'graphic'],
      },
      {
        id: '00000000-0000-4000-8000-000000005105',
        type: 'single',
        part: 3,
        group: 'p3-conv-1',
        passage: 'Lịch phòng họp (Graphic kèm hội thoại):\n• Room A (Tầng 2): 09:00 – 10:30 · Marketing\n• Room B (Tầng 3): 11:00 – 12:00 · Product Review\n• Room C (Tầng 4): 14:00 – 15:30 · Client Briefing',
        prompt: 'What does the man say he will do next?',
        options: [
          { key: 'A', text: 'Send an updated calendar invite' },
          { key: 'B', text: 'Print extra handouts' },
          { key: 'C', text: 'Meet the client in the lobby' },
          { key: 'D', text: 'Check the microphone battery' },
        ],
        resources: [
          {
            kind: 'audio',
            title: 'Part 3 · Conversation 1 (Q3–Q5)',
            assetId: '00000000-0000-4000-8000-000000005904',
            durationSeconds: 56,
          },
        ],
        tags: ['part3', 'next-action'],
      },
      // PART 5: Standalone Incomplete Sentence (NO left passage!)
      {
        id: '00000000-0000-4000-8000-000000005106',
        type: 'single',
        part: 5,
        prompt: 'All travel reimbursement forms must be submitted ___ the end of the month.',
        options: [
          { key: 'A', text: 'by' },
          { key: 'B', text: 'until' },
          { key: 'C', text: 'during' },
          { key: 'D', text: 'among' },
        ],
        resources: [],
        tags: ['part5', 'prepositions'],
      },
      // PART 6: Text Completion (1 passage with numbered blanks -> grouped questions)
      {
        id: '00000000-0000-4000-8000-000000005107',
        type: 'single',
        part: 6,
        group: 'p6-memo-1',
        passage: 'MEMO — Office Energy Saving Initiative\n\nStarting Monday, all staff are asked to turn off desk monitors before leaving. This simple step will [7] our monthly electricity expenses significantly. [8] Please contact Building Operations if your workstation requires overnight updates.',
        prompt: 'Chọn từ phù hợp cho chỗ trống [7]:',
        options: [
          { key: 'A', text: 'reduce' },
          { key: 'B', text: 'reduction' },
          { key: 'C', text: 'reduced' },
          { key: 'D', text: 'reducing' },
        ],
        resources: [],
        tags: ['part6', 'word-form'],
      },
      {
        id: '00000000-0000-4000-8000-000000005108',
        type: 'single',
        part: 6,
        group: 'p6-memo-1',
        passage: 'MEMO — Office Energy Saving Initiative\n\nStarting Monday, all staff are asked to turn off desk monitors before leaving. This simple step will [7] our monthly electricity expenses significantly. [8] Please contact Building Operations if your workstation requires overnight updates.',
        prompt: 'Chọn câu phù hợp nhất điền vào vị trí [8]:',
        options: [
          { key: 'A', text: 'The cafeteria will open early on Friday.' },
          { key: 'B', text: 'In addition, motion sensors have been installed in meeting rooms.' },
          { key: 'C', text: 'Parking permits can be renewed online.' },
          { key: 'D', text: 'We hired two new accountants last week.' },
        ],
        resources: [],
        tags: ['part6', 'sentence-insertion'],
      },
      // PART 7: Double Passage (v1.1 explicit passages[] + v1.0 passage fallback)
      {
        id: '00000000-0000-4000-8000-000000005109',
        type: 'single',
        part: 7,
        group: 'p7-double-1',
        passages: [
          'NOTICE: Annual Tech Workshop\nDate: Friday, May 15\nTime: 9:00 AM – 4:00 PM (Check-in begins at 8:45 AM)\nLocation: Room 4, West Wing',
          'EMAIL: Re: Workshop Registration\nFrom: Minh Tran <minh@company.com>\nTo: Events Team\nHi team, I registered for the May 15 workshop, but my train arrives at 9:10 AM. May I still join the first session in Room 4?',
        ],
        passage: 'NOTICE: Annual Tech Workshop\nDate: Friday, May 15\nTime: 9:00 AM – 4:00 PM (Check-in begins at 8:45 AM)\nLocation: Room 4, West Wing\n---\nEMAIL: Re: Workshop Registration\nFrom: Minh Tran <minh@company.com>\nTo: Events Team\nHi team, I registered for the May 15 workshop, but my train arrives at 9:10 AM. May I still join the first session in Room 4?',
        prompt: 'According to the notice, what happens at 8:45 AM?',
        options: [
          { key: 'A', text: 'The keynote speech ends' },
          { key: 'B', text: 'Participant check-in begins' },
          { key: 'C', text: 'Lunch is served in the West Wing' },
          { key: 'D', text: 'Train shuttles depart' },
        ],
        resources: [],
        tags: ['part7', 'double-passage'],
      },
      {
        id: '00000000-0000-4000-8000-000000005110',
        type: 'single',
        part: 7,
        group: 'p7-double-1',
        passages: [
          'NOTICE: Annual Tech Workshop\nDate: Friday, May 15\nTime: 9:00 AM – 4:00 PM (Check-in begins at 8:45 AM)\nLocation: Room 4, West Wing',
          'EMAIL: Re: Workshop Registration\nFrom: Minh Tran <minh@company.com>\nTo: Events Team\nHi team, I registered for the May 15 workshop, but my train arrives at 9:10 AM. May I still join the first session in Room 4?',
        ],
        passage: 'NOTICE: Annual Tech Workshop\nDate: Friday, May 15\nTime: 9:00 AM – 4:00 PM (Check-in begins at 8:45 AM)\nLocation: Room 4, West Wing\n---\nEMAIL: Re: Workshop Registration\nFrom: Minh Tran <minh@company.com>\nTo: Events Team\nHi team, I registered for the May 15 workshop, but my train arrives at 9:10 AM. May I still join the first session in Room 4?',
        prompt: 'Why did Minh Tran write the e-mail?',
        options: [
          { key: 'A', text: 'To request a refund' },
          { key: 'B', text: 'To change the workshop location' },
          { key: 'C', text: 'To ask about arriving slightly late' },
          { key: 'D', text: 'To volunteer as a speaker' },
        ],
        resources: [],
        tags: ['part7', 'double-passage'],
      },
    ],
  }

  const activeAttempt = deepClone(rawFixtures.getAttempt.active) as Attempt
  const submittedSample = deepClone(rawFixtures.getResult.submitted) as Result
  submittedSample.attempt.id = SAMPLE_SUBMITTED_ATTEMPT_ID

  const decks = deepClone(rawFixtures.listCards) as Record<string, Card[]>

  // Enrich "Từ vựng Flashcard" (00000000-0000-4000-8000-000000000600) with multiple chapters & day decks
  // so learners can organize vocabulary by topic in Course Detail and pick subsets to launch straight into Flashcard Study!
  const vocabCourseId = '00000000-0000-4000-8000-000000000600'
  if (outlines[vocabCourseId]) {
    const ch1 = outlines[vocabCourseId].chapters[0]
    if (ch1) {
      ch1.title = 'Chủ đề 1 · Office & Workplace'
      ch1.lessons.push({
        id: VOCAB_DAY02_LESSON_ID,
        title: 'Day 02 · Meetings & Deadlines',
        status: 'published',
        allowManual: true,
        progress: { done: 0, total: 1, percent: 0, firstCompletedAt: null },
      })
    }
    outlines[vocabCourseId].chapters.push({
      id: '00000000-0000-4000-8000-000000000629',
      title: 'Chủ đề 2 · Travel & Contracts',
      lessons: [
        {
          id: VOCAB_DAY03_LESSON_ID,
          title: 'Day 03 · Business Travel',
          status: 'published',
          allowManual: true,
          progress: { done: 0, total: 1, percent: 0, firstCompletedAt: null },
        },
        {
          id: VOCAB_DAY04_LESSON_ID,
          title: 'Day 04 · Contracts & Negotiations',
          status: 'published',
          allowManual: true,
          progress: { done: 0, total: 1, percent: 0, firstCompletedAt: null },
        },
      ],
    })
    const totalVocabLessons = outlines[vocabCourseId].chapters.reduce(
      (sum, c) => sum + c.lessons.length,
      0,
    )
    outlines[vocabCourseId].course.progress.total = totalVocabLessons
    const listVocabCourse = courses.find((c) => c.id === vocabCourseId)
    if (listVocabCourse) listVocabCourse.progress.total = totalVocabLessons
  }

  lessons[VOCAB_DAY02_LESSON_ID] = {
    id: VOCAB_DAY02_LESSON_ID,
    title: 'Day 02 · Meetings & Deadlines',
    status: 'published',
    allowManual: true,
    progress: { done: 0, total: 1, percent: 0, firstCompletedAt: null },
    courseId: vocabCourseId,
    chapterId: '00000000-0000-4000-8000-000000000601',
    runId: null,
    activities: [
      {
        id: VOCAB_DAY02_DECK_ID,
        type: 'ACT08',
        title: 'Day 02 · Meetings & Deadlines',
        required: true,
        estimatedSeconds: 300,
        resources: [],
        completed: false,
        actualSeconds: 0,
      },
    ],
  }

  lessons[VOCAB_DAY03_LESSON_ID] = {
    id: VOCAB_DAY03_LESSON_ID,
    title: 'Day 03 · Business Travel',
    status: 'published',
    allowManual: true,
    progress: { done: 0, total: 1, percent: 0, firstCompletedAt: null },
    courseId: vocabCourseId,
    chapterId: '00000000-0000-4000-8000-000000000629',
    runId: null,
    activities: [
      {
        id: VOCAB_DAY03_DECK_ID,
        type: 'ACT08',
        title: 'Day 03 · Business Travel',
        required: true,
        estimatedSeconds: 300,
        resources: [],
        completed: false,
        actualSeconds: 0,
      },
    ],
  }

  lessons[VOCAB_DAY04_LESSON_ID] = {
    id: VOCAB_DAY04_LESSON_ID,
    title: 'Day 04 · Contracts & Negotiations',
    status: 'published',
    allowManual: true,
    progress: { done: 0, total: 1, percent: 0, firstCompletedAt: null },
    courseId: vocabCourseId,
    chapterId: '00000000-0000-4000-8000-000000000629',
    runId: null,
    activities: [
      {
        id: VOCAB_DAY04_DECK_ID,
        type: 'ACT08',
        title: 'Day 04 · Contracts & Negotiations (Ngưỡng 80%)',
        required: true,
        estimatedSeconds: 420,
        minScorePercent: 80,
        resources: [],
        completed: false,
        actualSeconds: 0,
      },
    ],
  }

  decks[VOCAB_DAY02_DECK_ID] = [
    {
      id: '00000000-0000-4000-8000-000000006201',
      front: 'delegate',
      back: 'ủy quyền, phân công việc',
      example: 'A good manager knows how to delegate routine tasks effectively.',
    },
    {
      id: '00000000-0000-4000-8000-000000006202',
      front: 'mandatory',
      back: 'bắt buộc',
      example: 'Attendance at the safety briefing is mandatory for all staff.',
    },
    {
      id: '00000000-0000-4000-8000-000000006203',
      front: 'postpone',
      back: 'trì hoãn, dời lại',
      example: 'The launch event was postponed due to severe weather.',
    },
    {
      id: '00000000-0000-4000-8000-000000006204',
      front: 'minutes',
      back: 'biên bản cuộc họp',
      example: 'Please distribute the meeting minutes before 5 P.M.',
    },
  ]

  decks[VOCAB_DAY03_DECK_ID] = [
    {
      id: '00000000-0000-4000-8000-000000006301',
      front: 'itinerary',
      back: 'lịch trình chuyến đi',
      example: 'The travel agency sent the updated flight itinerary by email.',
    },
    {
      id: '00000000-0000-4000-8000-000000006302',
      front: 'reimburse',
      back: 'hoàn trả chi phí',
      example: 'The company will reimburse all reasonable travel expenses.',
    },
    {
      id: '00000000-0000-4000-8000-000000006303',
      front: 'accommodations',
      back: 'chỗ ở, khách sạn',
      example: 'Hotel accommodations near the convention center fill up quickly.',
    },
    {
      id: '00000000-0000-4000-8000-000000006304',
      front: 'departure',
      back: 'giờ khởi hành',
      example: 'Passengers should arrive two hours prior to departure.',
    },
  ]

  decks[VOCAB_DAY04_DECK_ID] = [
    {
      id: '00000000-0000-4000-8000-000000006401',
      front: 'clause',
      back: 'điều khoản',
      example: 'Please review the confidentiality clause carefully before signing.',
    },
    {
      id: '00000000-0000-4000-8000-000000006402',
      front: 'mutual',
      back: 'lẫn nhau',
      example: 'Both parties reached a mutual agreement on the delivery schedule.',
    },
    {
      id: '00000000-0000-4000-8000-000000006403',
      front: 'amendment',
      back: 'bản sửa đổi',
      example: 'Any amendment to the contract must be approved in writing.',
    },
    {
      id: '00000000-0000-4000-8000-000000006404',
      front: 'terminate',
      back: 'chấm dứt',
      example: 'Either side may terminate the lease with thirty days notice.',
    },
    {
      id: '00000000-0000-4000-8000-000000006405',
      front: 'comply',
      back: 'tuân thủ',
      example: 'All suppliers must comply with international safety standards.',
    },
    {
      id: '00000000-0000-4000-8000-000000006406',
      front: 'renewal',
      back: 'gia hạn',
      example: 'The software license renewal is due at the end of June.',
    },
    {
      id: '00000000-0000-4000-8000-000000006407',
      front: 'warranty',
      back: 'bảo hành',
      example: 'Each printer includes a two-year hardware warranty.',
    },
    {
      id: '00000000-0000-4000-8000-000000006408',
      front: 'liability',
      back: 'trách nhiệm pháp lý',
      example: 'The contract limits the vendor liability for shipping delays.',
    },
    {
      id: '00000000-0000-4000-8000-000000006409',
      front: 'signature',
      back: 'chữ ký',
      example: 'A director signature is required for purchases above five thousand dollars.',
    },
    {
      id: '00000000-0000-4000-8000-000000006410',
      front: 'consensus',
      back: 'sự đồng thuận',
      example: 'The board finally reached a consensus on the merger terms.',
    },
  ]

  // Assign deterministic resourceId & v1.1 fields to all lesson resources and activities
  assignStableResourceIds(lessons)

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
      [FULL_ETS_DEMO_ATTEMPT_ID]: etsDemoAttempt,
      [SW_EXAM_ATTEMPT_ID]: swExamAttempt,
      [SAMPLE_SUBMITTED_ATTEMPT_ID]: submittedSample.attempt,
    },
    results: {
      [SAMPLE_SUBMITTED_ATTEMPT_ID]: submittedSample,
    },
    attemptSummaries: [
      {
        id: SW_EXAM_ATTEMPT_ID,
        activityId: SW_EXAM_ACTIVITY_ID,
        title: 'Đề thi mẫu TOEIC Nói – Viết (Speaking & Writing ETS)',
        startedAt: swExamAttempt.startedAt,
        state: 'active',
        scorePercent: null,
      },
      {
        id: FULL_ETS_DEMO_ATTEMPT_ID,
        activityId: FULL_ETS_DEMO_ACTIVITY_ID,
        title: 'Mini Test Chuẩn ETS (Part 1, 2, 3, 5, 6, 7)',
        startedAt: etsDemoAttempt.startedAt,
        state: 'active',
        scorePercent: null,
      },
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
    processedEvents: {},
  }
}

let cachedDb: MockDbState | null = null
let cachedScenarios: MockScenarios | null = null

export function getMockDb(): MockDbState {
  if (cachedDb) return cachedDb
  try {
    const saved = localStorage.getItem(STORAGE_KEY) ?? sessionStorage.getItem(STORAGE_KEY)
    if (saved) {
      cachedDb = JSON.parse(saved) as MockDbState
      if (!cachedDb.processedEvents) cachedDb.processedEvents = {}
      assignStableResourceIds(cachedDb.lessons)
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cachedDb))
  } catch {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(cachedDb))
    } catch {
      // ignore
    }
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
