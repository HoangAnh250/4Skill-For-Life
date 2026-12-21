import createClient from 'openapi-fetch'
import type { paths } from './schema'
import { ApiError, type Problem } from './types'

export function createLearningClient(baseUrl = '/api/v1') {
  return createClient<paths>({
    baseUrl,
    credentials: 'include',
  })
}

export const httpClient = createLearningClient(
  import.meta.env.VITE_API_BASE_URL || '/api/v1',
)

export function unwrapResponse<T>(result: {
  data?: T
  error?: unknown
  response: Response
}): T {
  if (result.error) {
    throw new ApiError(result.response.status, result.error as Partial<Problem>)
  }
  return result.data as T
}

