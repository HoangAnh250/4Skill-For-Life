import { httpClient, unwrapResponse } from './httpClient'
import { mockLearningService } from './mock/mockService'
import type {
  Access,
  AccessInput,
  Activity,
  ActivityInput,
  AdminStats,
  AdminUser,
  Answers,
  Asset,
  AssetInput,
  Attempt,
  AttemptSummary,
  Card,
  CardInput,
  Change,
  Chapter,
  ChapterInput,
  Checkpoint,
  Commit,
  Course,
  CourseInput,
  Deck,
  DeckGroup,
  DeckSummary,
  Flags,
  Folder,
  FolderInput,
  Forgot,
  Grant,
  GrantInput,
  ImportInput,
  Incident,
  IncidentInput,
  Inspection,
  Invite,
  InviteInput,
  Lesson,
  LessonAction,
  LessonInput,
  Library,
  ListCoursesParams,
  ListDecksParams,
  ListPracticeActivitiesParams,
  Login,
  Mark,
  MarkInput,
  Move,
  Outline,
  Paper,
  PersonalCard,
  Plan,
  PlanInput,
  PracticeItem,
  Preferences,
  Preview,
  Profile,
  ProfileInput,
  Register,
  Reset,
  Result,
  Review,
  ReviewInput,
  Run,
  RunInput,
  Schedule,
  Scope,
  Start,
  Stats,
  Task,
  Tile,
  TrashItem,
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

  // Phase 2 + API v1.1.0 Catalogs (C01, C02, C05)
  listPracticeActivities(params?: ListPracticeActivitiesParams): Promise<PracticeItem[]>
  listDecks(params?: ListDecksParams): Promise<DeckSummary[]>
  listCardsBatch(activityIds: string[]): Promise<DeckGroup[]>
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

  // Phase 3: Auth, Authoring, Sharing, Storage, Import, Admin
  login(input: Login): Promise<Profile>
  register(input: Register): Promise<Profile>
  logout(): Promise<void>
  forgotPassword(input: Forgot): Promise<void>
  resetPassword(input: Reset): Promise<void>
  changePassword(input: Change): Promise<void>
  updateProfile(input: ProfileInput): Promise<Profile>

  createCourse(input: CourseInput): Promise<Course>
  editCourse(courseId: string, input: CourseInput): Promise<Course>
  deleteCourse(courseId: string): Promise<void>
  createChapter(courseId: string, input: ChapterInput): Promise<Chapter>
  createLesson(chapterId: string, input: LessonInput): Promise<Lesson>
  editLesson(lessonId: string, input: LessonInput): Promise<Lesson>
  createActivity(lessonId: string, input: ActivityInput): Promise<Activity>
  editActivity(activityId: string, input: ActivityInput): Promise<Activity>
  getAuthorPaper(activityId: string): Promise<Paper>
  savePaper(activityId: string, input: Paper): Promise<Paper>
  saveDeck(activityId: string, input: Deck): Promise<Card[]>

  setVisibility(courseId: string, body: Scope): Promise<Course>
  listGrants(courseId: string): Promise<Grant[]>
  setGrant(courseId: string, body: GrantInput): Promise<Grant>
  revokeGrant(courseId: string, userId: string): Promise<void>
  duplicateCourse(courseId: string): Promise<Course>

  browseLibrary(courseId: string, folderId?: string | null, q?: string): Promise<Library>
  createFolder(courseId: string, input: FolderInput): Promise<Folder>
  prepareUpload(courseId: string, input: UploadInput): Promise<Upload>
  editAsset(assetId: string, input: AssetInput): Promise<Asset>
  deleteAsset(assetId: string): Promise<void>
  listTrash(): Promise<TrashItem[]>
  restoreItem(itemId: string): Promise<void>

  previewImport(courseId: string, input: ImportInput): Promise<Preview>
  getPreview(importId: string): Promise<Preview>
  commitImport(importId: string, body: Commit): Promise<Activity[]>

  listInvites(): Promise<Invite[]>
  createInvite(input: InviteInput): Promise<Invite>
  disableInvite(inviteId: string): Promise<void>
  listUsers(q?: string): Promise<AdminUser[]>
  getUserStats(userId: string): Promise<AdminStats>
  inspectResource(userId: string, input: IncidentInput): Promise<Inspection>
  listIncidents(): Promise<Incident[]>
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
    return unwrapResponse(await httpClient.GET('/lessons/{id}', { params: { path: { id } } }))
  },
  async startRun(courseId, body) {
    return unwrapResponse(
      await httpClient.POST('/courses/{courseId}/runs', { params: { path: { courseId } }, body }),
    )
  },
  async listRuns(courseId) {
    return unwrapResponse(
      await httpClient.GET('/courses/{courseId}/runs', { params: { path: { courseId } } }),
    )
  },
  async requestAccess(id, body) {
    return unwrapResponse(
      await httpClient.POST('/assets/{id}/access', { params: { path: { id } }, body }),
    )
  },
  async preparePrivateUpload(body, purpose = 'recording') {
    return unwrapResponse(
      await httpClient.POST('/me/uploads', { params: { query: { purpose } }, body }),
    )
  },
  async finishUpload(id) {
    return unwrapResponse(
      await httpClient.POST('/uploads/{id}/complete', { params: { path: { id } } }),
    )
  },
  async saveProgress(id, body) {
    return unwrapResponse(
      await httpClient.PUT('/activities/{id}/progress', { params: { path: { id } }, body }),
    )
  },
  async setLessonProgress(id, body) {
    return unwrapResponse(
      await httpClient.PUT('/lessons/{id}/progress', { params: { path: { id } }, body }),
    )
  },
  async listMarks(lessonId) {
    return unwrapResponse(
      await httpClient.GET('/me/marks', { params: { query: lessonId ? { lessonId } : undefined } }),
    )
  },
  async createMark(body) {
    return unwrapResponse(await httpClient.POST('/me/marks', { body }))
  },
  async updateMark(id, body) {
    return unwrapResponse(await httpClient.PUT('/me/marks/{id}', { params: { path: { id } }, body }))
  },
  async deleteMark(id) {
    await httpClient.DELETE('/me/marks/{id}', { params: { path: { id } } })
  },
  async moveItem(courseId, body) {
    await httpClient.PUT('/courses/{courseId}/order', { params: { path: { courseId } }, body })
  },
  async listPracticeActivities(params) {
    return unwrapResponse(
      await httpClient.GET('/me/practice-activities', {
        params: {
          query: params
            ? {
                source: params.source,
                courseId: params.courseId || undefined,
                q: params.q?.trim() || undefined,
              }
            : undefined,
        },
      }),
    )
  },
  async listDecks(params) {
    return unwrapResponse(
      await httpClient.GET('/me/decks', {
        params: {
          query: params
            ? {
                courseId: params.courseId || undefined,
                q: params.q?.trim() || undefined,
              }
            : undefined,
        },
      }),
    )
  },
  async listCardsBatch(activityIds) {
    const dedup = Array.from(new Set(activityIds.map((id) => id.trim()).filter(Boolean)))
    if (dedup.length === 0) return []
    const CHUNK_SIZE = 50
    const results: DeckGroup[] = []
    for (let i = 0; i < dedup.length; i += CHUNK_SIZE) {
      const chunk = dedup.slice(i, i + CHUNK_SIZE)
      const groups = unwrapResponse(
        await httpClient.GET('/cards', {
          params: { query: { activityIds: chunk } },
          querySerializer: (q) => {
            const ids = Array.isArray(q.activityIds) ? q.activityIds : []
            return `activityIds=${ids.map((id) => encodeURIComponent(String(id))).join(',')}`
          },
        }),
      )
      results.push(...groups)
    }
    return results
  },
  async listAttempts() {
    return unwrapResponse(await httpClient.GET('/me/attempts'))
  },
  async startAttempt(id, body) {
    return unwrapResponse(
      await httpClient.POST('/activities/{id}/attempts', { params: { path: { id } }, body }),
    )
  },
  async getAttempt(id) {
    return unwrapResponse(await httpClient.GET('/attempts/{id}', { params: { path: { id } } }))
  },
  async saveAnswers(id, body) {
    return unwrapResponse(
      await httpClient.PUT('/attempts/{id}/answers', { params: { path: { id } }, body }),
    )
  },
  async submitAttempt(id, body) {
    return unwrapResponse(
      await httpClient.POST('/attempts/{id}/submit', { params: { path: { id } }, body }),
    )
  },
  async getResult(id) {
    return unwrapResponse(
      await httpClient.GET('/attempts/{id}/result', { params: { path: { id } } }),
    )
  },
  async listCards(id) {
    return unwrapResponse(
      await httpClient.GET('/activities/{id}/cards', { params: { path: { id } } }),
    )
  },
  async personalCards() {
    return unwrapResponse(await httpClient.GET('/me/cards'))
  },
  async addCard(body) {
    return unwrapResponse(await httpClient.POST('/me/cards', { body }))
  },
  async editCard(id, body) {
    return unwrapResponse(await httpClient.PUT('/me/cards/{id}', { params: { path: { id } }, body }))
  },
  async deleteCard(id) {
    await httpClient.DELETE('/me/cards/{id}', { params: { path: { id } } })
  },
  async rateCard(id, body) {
    return unwrapResponse(
      await httpClient.POST('/cards/{id}/reviews', { params: { path: { id } }, body }),
    )
  },
  async listReviews() {
    return unwrapResponse(await httpClient.GET('/me/reviews'))
  },
  async rescheduleReview(id, body) {
    return unwrapResponse(
      await httpClient.PUT('/me/reviews/{id}', { params: { path: { id } }, body }),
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
  async login(body) {
    return unwrapResponse(await httpClient.POST('/auth/login', { body }))
  },
  async register(body) {
    return unwrapResponse(await httpClient.POST('/auth/register', { body }))
  },
  async logout() {
    await httpClient.POST('/auth/logout')
  },
  async forgotPassword(body) {
    await httpClient.POST('/auth/forgot', { body })
  },
  async resetPassword(body) {
    await httpClient.POST('/auth/reset', { body })
  },
  async changePassword(body) {
    await httpClient.POST('/auth/password', { body })
  },
  async updateProfile(body) {
    return unwrapResponse(await httpClient.PUT('/me', { body }))
  },
  async createCourse(body) {
    return unwrapResponse(await httpClient.POST('/courses', { body }))
  },
  async editCourse(courseId, body) {
    return unwrapResponse(
      await httpClient.PUT('/courses/{courseId}', { params: { path: { courseId } }, body }),
    )
  },
  async deleteCourse(courseId) {
    await httpClient.DELETE('/courses/{courseId}', { params: { path: { courseId } } })
  },
  async createChapter(courseId, body) {
    return unwrapResponse(
      await httpClient.POST('/courses/{courseId}/chapters', {
        params: { path: { courseId } },
        body,
      }),
    )
  },
  async createLesson(id, body) {
    return unwrapResponse(
      await httpClient.POST('/chapters/{id}/lessons', { params: { path: { id } }, body }),
    )
  },
  async editLesson(id, body) {
    return unwrapResponse(await httpClient.PUT('/lessons/{id}', { params: { path: { id } }, body }))
  },
  async createActivity(id, body) {
    return unwrapResponse(
      await httpClient.POST('/lessons/{id}/activities', { params: { path: { id } }, body }),
    )
  },
  async editActivity(id, body) {
    return unwrapResponse(
      await httpClient.PUT('/activities/{id}', { params: { path: { id } }, body }),
    )
  },
  async getAuthorPaper(id) {
    return unwrapResponse(
      await httpClient.GET('/activities/{id}/paper', { params: { path: { id } } }),
    )
  },
  async savePaper(id, body) {
    return unwrapResponse(
      await httpClient.PUT('/activities/{id}/paper', { params: { path: { id } }, body }),
    )
  },
  async saveDeck(id, body) {
    return unwrapResponse(
      await httpClient.PUT('/activities/{id}/deck', { params: { path: { id } }, body }),
    )
  },
  async setVisibility(courseId, body) {
    return unwrapResponse(
      await httpClient.PUT('/courses/{courseId}/visibility', {
        params: { path: { courseId } },
        body,
      }),
    )
  },
  async listGrants(courseId) {
    return unwrapResponse(
      await httpClient.GET('/courses/{courseId}/grants', { params: { path: { courseId } } }),
    )
  },
  async setGrant(courseId, body) {
    return unwrapResponse(
      await httpClient.PUT('/courses/{courseId}/grants', {
        params: { path: { courseId } },
        body,
      }),
    )
  },
  async revokeGrant(courseId, userId) {
    await httpClient.DELETE('/courses/{courseId}/grants/{userId}', {
      params: { path: { courseId, userId } },
    })
  },
  async duplicateCourse(courseId) {
    return unwrapResponse(
      await httpClient.POST('/courses/{courseId}/copies', { params: { path: { courseId } } }),
    )
  },
  async browseLibrary(courseId, folderId, q) {
    return unwrapResponse(
      await httpClient.GET('/courses/{courseId}/library', {
        params: {
          path: { courseId },
          query: { folderId: folderId ?? undefined, q: q || undefined },
        },
      }),
    )
  },
  async createFolder(courseId, body) {
    return unwrapResponse(
      await httpClient.POST('/courses/{courseId}/folders', {
        params: { path: { courseId } },
        body,
      }),
    )
  },
  async prepareUpload(courseId, body) {
    return unwrapResponse(
      await httpClient.POST('/courses/{courseId}/uploads', {
        params: { path: { courseId } },
        body,
      }),
    )
  },
  async editAsset(id, body) {
    return unwrapResponse(await httpClient.PUT('/assets/{id}', { params: { path: { id } }, body }))
  },
  async deleteAsset(id) {
    await httpClient.DELETE('/assets/{id}', { params: { path: { id } } })
  },
  async listTrash() {
    return unwrapResponse(await httpClient.GET('/me/trash'))
  },
  async restoreItem(id) {
    await httpClient.POST('/me/trash/{id}/restore', { params: { path: { id } } })
  },
  async previewImport(courseId, body) {
    return unwrapResponse(
      await httpClient.POST('/courses/{courseId}/imports', {
        params: { path: { courseId } },
        body,
      }),
    )
  },
  async getPreview(id) {
    return unwrapResponse(await httpClient.GET('/imports/{id}', { params: { path: { id } } }))
  },
  async commitImport(id, body) {
    return unwrapResponse(
      await httpClient.POST('/imports/{id}/commit', { params: { path: { id } }, body }),
    )
  },
  async listInvites() {
    return unwrapResponse(await httpClient.GET('/admin/invites'))
  },
  async createInvite(body) {
    return unwrapResponse(await httpClient.POST('/admin/invites', { body }))
  },
  async disableInvite(id) {
    await httpClient.DELETE('/admin/invites/{id}', { params: { path: { id } } })
  },
  async listUsers(q) {
    return unwrapResponse(
      await httpClient.GET('/admin/users', { params: { query: q ? { q } : undefined } }),
    )
  },
  async getUserStats(id) {
    return unwrapResponse(
      await httpClient.GET('/admin/users/{id}/stats', { params: { path: { id } } }),
    )
  },
  async inspectResource(id, body) {
    return unwrapResponse(
      await httpClient.POST('/admin/users/{id}/inspections', { params: { path: { id } }, body }),
    )
  },
  async listIncidents() {
    return unwrapResponse(await httpClient.GET('/admin/incidents'))
  },
}

export const API_MODE = (import.meta.env.VITE_API_MODE || 'mock') as 'mock' | 'http'

export const learningService: LearningService =
  API_MODE === 'http' ? httpLearningService : mockLearningService
