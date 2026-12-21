import type { components } from './schema'

export type Schemas = components['schemas']

export type Problem = Schemas['Problem']
export type Profile = Schemas['Profile']
export type ProfileInput = Schemas['ProfileInput']
export type Usage = Schemas['Usage']
export type Course = Schemas['Course']
export type Outline = Schemas['Outline']
export type Chapter = Schemas['Chapter']
export type LessonSummary = Schemas['LessonSummary']
export type Lesson = Schemas['Lesson']
export type Activity = Schemas['Activity']
export type ActivityType = Schemas['ActivityType']
export type Resource = Schemas['Resource']
export type Permission = Schemas['Permission']
export type Visibility = Schemas['Visibility']
export type Skill = Schemas['Skill']
export type Flags = Schemas['Flags']
export type Move = Schemas['Move']
export type AccessInput = Schemas['AccessInput']
export type Access = Schemas['Access']
export type UploadInput = Schemas['UploadInput']
export type Upload = Schemas['Upload']
export type Asset = Schemas['Asset']
export type RunInput = Schemas['RunInput']
export type Run = Schemas['Run']
export type Checkpoint = Schemas['Checkpoint']
export type LessonAction = Schemas['LessonAction']
export type MarkInput = Schemas['MarkInput']
export type Mark = Schemas['Mark']
export type Widget = Schemas['Widget']
export type Layout = Schemas['Layout']
export type Preferences = Schemas['Preferences']
export type Tile = Schemas['Tile']
export type TileItem = Schemas['TileItem']
export type PlanInput = Schemas['PlanInput']
export type Plan = Schemas['Plan']
export type Task = Schemas['Task']
export type Stats = Schemas['Stats']
export type Point = Schemas['Point']

// Phase 2 Practice & Flashcard schemas
export type Start = Schemas['Start']
export type Question = Schemas['Question']
export type Option = Schemas['Option']
export type Answer = Schemas['Answer']
export type Answers = Schemas['Answers']
export type Attempt = Schemas['Attempt']
export type Feedback = Schemas['Feedback']
export type Result = Schemas['Result']
export type AttemptSummary = Schemas['AttemptSummary']
export type CardInput = Schemas['CardInput']
export type Card = Schemas['Card']
export type PersonalCard = Schemas['PersonalCard']
export type ReviewInput = Schemas['ReviewInput']
export type Review = Schemas['Review']
export type Schedule = Schemas['Schedule']

export type CourseTab =
  | 'all'
  | 'owned'
  | 'learning'
  | 'completed'
  | 'shared'
  | 'public'
  | 'favorite'
  | 'archived'

export interface ListCoursesParams {
  tab?: CourseTab
  q?: string
  skill?: Skill
  category?: string
  level?: string
  tag?: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly traceId?: string
  readonly errors: Array<{ field: string; message: string }>

  constructor(status: number, problem?: Partial<Problem>) {
    super(problem?.message || `Yêu cầu thất bại (HTTP ${status})`)
    this.name = 'ApiError'
    this.status = status
    this.code = problem?.code || `HTTP_${status}`
    this.traceId = problem?.traceId
    this.errors = problem?.errors ?? []
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}
