import { httpClient, unwrapResponse } from './httpClient'
import { mockLearningService } from './mock/mockService'
import type {
  Access,
  AccessInput,
  Activity,
  Answers,
  Asset,
  Attempt,
  AttemptSummary,
  Card,
  CardInput,
  Checkpoint,
  Course,
  Flags,
  Lesson,
  LessonAction,
  ListCoursesParams,
  Mark,
  MarkInput,
  Move,
  Outline,
  PersonalCard,
  Plan,
  PlanInput,
  Preferences,
  Profile,
  Result,
  Review,
  ReviewInput,
  Run,
  RunInput,
  Schedule,
  Start,
  Stats,
  Task,
  Tile,
  Upload,
  UploadInput,
  Usage,
} from './types'

export interface LearningService {
  // Phase 1
  getProfile(): Promise<Profile>
  getUsage(): Promise<Usage>
  getPreferences(): Promise<Preferences>
  savePreferences(input: Preferences): Promise<Preferences>
  getDashboard(): Promise<Tile[]>
  listCourses(params?: ListCoursesParams): Promise<Course[]>
  setFlags(courseId: string, flags: Flags): Promise<Course>
  getOutline(courseId: string): Promise<Outline>
  getPlan(courseId: string): Promise<Plan>
  savePlan(courseId: string, input: PlanInput): Promise<Plan>
  getLesson(lessonId: string): Promise<Lesson>
  startRun(courseId: string, input: RunInput): Promise<Run>
  listRuns(courseId: string): Promise<Run[]>
  requestAccess(assetId: string, input: AccessInput): Promise<Access>
  preparePrivateUpload(input: UploadInput, purpose?: 'avatar' | 'recording' | 'submission'): Promise<Upload>
  finishUpload(uploadId: string): Promise<Asset>
  saveProgress(activityId: string, checkpoint: Checkpoint): Promise<Activity>
  setLessonProgress(lessonId: string, body: LessonAction): Promise<Lesson>
  listMarks(lessonId?: string): Promise<Mark[]>
  createMark(input: MarkInput): Promise<Mark>
  updateMark(markId: string, input: MarkInput): Promise<Mark>
  deleteMark(markId: string): Promise<void>
  moveItem(courseId: string, move: Move): Promise<void>

  // Phase 2: Practice, Flashcards, Planner & Stats
  listAttempts(): Promise<AttemptSummary[]>
  startAttempt(activityId: string, body: Start): Promise<Attempt>
  getAttempt(attemptId: string): Promise<Attempt>
  saveAnswers(attemptId: string, body: Answers): Promise<Attempt>
  submitAttempt(attemptId: string, body: Answers): Promise<Result>
  getResult(attemptId: string): Promise<Result>
  listCards(activityId: string): Promise<Card[]>
  personalCards(): Promise<Card[]>
  addCard(input: PersonalCard): Promise<Card>
  editCard(cardId: string, input: CardInput): Promise<Card>
  deleteCard(cardId: string): Promise<void>
  rateCard(cardId: string, input: ReviewInput): Promise<Review>
  listReviews(): Promise<Review[]>
  rescheduleReview(reviewId: string, body: Schedule): Promise<Review>
  getPlanner(): Promise<Task[]>
  courseStats(courseId: string, runId?: string): Promise<Stats>
}

const httpLearningService: LearningService = {
  async getProfile() {
    return unwrapResponse(await httpClient.GET('/me'))
  },
  async getUsage() {
    return unwrapResponse(await httpClient.GET('/me/storage'))
  },
  async getPreferences() {
    return unwrapResponse(await httpClient.GET('/me/preferences'))
  },
  async savePreferences(body) {
    return unwrapResponse(await httpClient.PUT('/me/preferences', { body }))
  },
  async getDashboard() {
    return unwrapResponse(await httpClient.GET('/me/dashboard'))
  },
  async listCourses(params) {
    return unwrapResponse(await httpClient.GET('/courses', { params: { query: params } }))
  },
  async setFlags(courseId, body) {
    return unwrapResponse(
      await httpClient.PUT('/courses/{courseId}/flags', {
        params: { path: { courseId } },
        body,
      }),
    )
  },
  async getOutline(courseId) {
    return unwrapResponse(
      await httpClient.GET('/courses/{courseId}', {
        params: { path: { courseId } },
      }),
    )
  },
  async getPlan(courseId) {
    return unwrapResponse(
      await httpClient.GET('/courses/{courseId}/plan', {
        params: { path: { courseId } },
      }),
    )
  },
  async savePlan(courseId, body) {
    return unwrapResponse(
      await httpClient.PUT('/courses/{courseId}/plan', {
        params: { path: { courseId } },
        body,
      }),
    )
  },
  async getLesson(id) {
    return unwrapResponse(
      await httpClient.GET('/lessons/{id}', {
        params: { path: { id } },
      }),
    )
  },
  async startRun(courseId, body) {
    return unwrapResponse(
      await httpClient.POST('/courses/{courseId}/runs', {
        params: { path: { courseId } },
        body,
      }),
    )
  },
  async listRuns(courseId) {
    return unwrapResponse(
      await httpClient.GET('/courses/{courseId}/runs', {
        params: { path: { courseId } },
      }),
    )
  },
  async requestAccess(id, body) {
    return unwrapResponse(
      await httpClient.POST('/assets/{id}/access', {
        params: { path: { id } },
        body,
      }),
    )
  },
  async preparePrivateUpload(body, purpose = 'recording') {
    return unwrapResponse(
      await httpClient.POST('/me/uploads', {
        params: { query: { purpose } },
        body,
      }),
    )
  },
  async finishUpload(id) {
    return unwrapResponse(
      await httpClient.POST('/uploads/{id}/complete', {
        params: { path: { id } },
      }),
    )
  },
  async saveProgress(id, body) {
    return unwrapResponse(
      await httpClient.PUT('/activities/{id}/progress', {
        params: { path: { id } },
        body,
      }),
    )
  },
  async setLessonProgress(id, body) {
    return unwrapResponse(
      await httpClient.PUT('/lessons/{id}/progress', {
        params: { path: { id } },
        body,
      }),
    )
  },
  async listMarks(lessonId) {
    return unwrapResponse(
      await httpClient.GET('/me/marks', {
        params: { query: lessonId ? { lessonId } : undefined },
      }),
    )
  },
  async createMark(body) {
    return unwrapResponse(await httpClient.POST('/me/marks', { body }))
  },
  async updateMark(id, body) {
    return unwrapResponse(
      await httpClient.PUT('/me/marks/{id}', {
        params: { path: { id } },
        body,
      }),
    )
  },
  async deleteMark(id) {
    await httpClient.DELETE('/me/marks/{id}', { params: { path: { id } } })
  },
  async moveItem(courseId, body) {
    await httpClient.PUT('/courses/{courseId}/order', {
      params: { path: { courseId } },
      body,
    })
  },
  async listAttempts() {
    return unwrapResponse(await httpClient.GET('/me/attempts'))
  },
  async startAttempt(id, body) {
    return unwrapResponse(
      await httpClient.POST('/activities/{id}/attempts', {
        params: { path: { id } },
        body,
      }),
    )
  },
  async getAttempt(id) {
    return unwrapResponse(
      await httpClient.GET('/attempts/{id}', {
        params: { path: { id } },
      }),
    )
  },
  async saveAnswers(id, body) {
    return unwrapResponse(
      await httpClient.PUT('/attempts/{id}/answers', {
        params: { path: { id } },
        body,
      }),
    )
  },
  async submitAttempt(id, body) {
    return unwrapResponse(
      await httpClient.POST('/attempts/{id}/submit', {
        params: { path: { id } },
        body,
      }),
    )
  },
  async getResult(id) {
    return unwrapResponse(
      await httpClient.GET('/attempts/{id}/result', {
        params: { path: { id } },
      }),
    )
  },
  async listCards(id) {
    return unwrapResponse(
      await httpClient.GET('/activities/{id}/cards', {
        params: { path: { id } },
      }),
    )
  },
  async personalCards() {
    return unwrapResponse(await httpClient.GET('/me/cards'))
  },
  async addCard(body) {
    return unwrapResponse(await httpClient.POST('/me/cards', { body }))
  },
  async editCard(id, body) {
    return unwrapResponse(
      await httpClient.PUT('/me/cards/{id}', {
        params: { path: { id } },
        body,
      }),
    )
  },
  async deleteCard(id) {
    await httpClient.DELETE('/me/cards/{id}', { params: { path: { id } } })
  },
  async rateCard(id, body) {
    return unwrapResponse(
      await httpClient.POST('/cards/{id}/reviews', {
        params: { path: { id } },
        body,
      }),
    )
  },
  async listReviews() {
    return unwrapResponse(await httpClient.GET('/me/reviews'))
  },
  async rescheduleReview(id, body) {
    return unwrapResponse(
      await httpClient.PUT('/me/reviews/{id}', {
        params: { path: { id } },
        body,
      }),
    )
  },
  async getPlanner() {
    return unwrapResponse(await httpClient.GET('/me/planner'))
  },
  async courseStats(courseId, runId) {
    return unwrapResponse(
      await httpClient.GET('/courses/{courseId}/stats', {
        params: { path: { courseId }, query: runId ? { runId } : undefined },
      }),
    )
  },
}

export const API_MODE = (import.meta.env.VITE_API_MODE || 'mock') as 'mock' | 'http'

export const learningService: LearningService =
  API_MODE === 'http' ? httpLearningService : mockLearningService
