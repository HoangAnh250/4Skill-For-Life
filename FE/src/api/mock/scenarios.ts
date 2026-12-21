export type MockPersona = 'owner' | 'viewer' | 'admin'

export interface MockScenarios {
  emptyCourses: boolean
  emptyDashboard: boolean
  forceForbidden: boolean
  simulateExpiredMediaOnce: boolean
  simulateNetworkError: boolean
  longTitlesStress: boolean
  persona: MockPersona
}

export const DEFAULT_MOCK_SCENARIOS: MockScenarios = {
  emptyCourses: false,
  emptyDashboard: false,
  forceForbidden: false,
  simulateExpiredMediaOnce: false,
  simulateNetworkError: false,
  longTitlesStress: false,
  persona: 'owner',
}

