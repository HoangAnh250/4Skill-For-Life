import { httpClient, unwrapResponse } from './httpClient'
import { mockLearningService } from './mock/mockService'
import type {
  Access,
  AccessInput,
  Activity,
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
  Plan,
  PlanInput,
  Preferences,
  Profile,
  Run,
  RunInput,
  Tile,
  Usage,
} from './types'

export interface LearningService {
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
  requestAccess(assetId: string, input: AccessInput): Promise<Access>
  saveProgress(activityId: string, checkpoint: Checkpoint): Promise<Activity>
  setLessonProgress(lessonId: string, body: LessonAction): Promise<Lesson>
  listMarks(lessonId?: string): Promise<Mark[]>
  createMark(input: MarkInput): Promise<Mark>
  deleteMark(markId: string): Promise<void>
  moveItem(courseId: string, move: Move): Promise<void>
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
  async requestAccess(id, body) {
    return unwrapResponse(
      await httpClient.POST('/assets/{id}/access', {
        params: { path: { id } },
        body,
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
  async deleteMark(id) {
    await httpClient.DELETE('/me/marks/{id}', { params: { path: { id } } })
  },
  async moveItem(courseId, body) {
    await httpClient.PUT('/courses/{courseId}/order', {
      params: { path: { courseId } },
      body,
    })
  },
}

export const API_MODE = (import.meta.env.VITE_API_MODE || 'mock') as 'mock' | 'http'

export const learningService: LearningService =
  API_MODE === 'http' ? httpLearningService : mockLearningService

