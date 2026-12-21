import { create } from 'zustand'
import {
  getMockScenarios,
  resetMockDb,
  updateMockScenarios,
} from '@/api/mock/mockStore'
import { resetExpiredTriggerCache } from '@/api/mock/mockService'
import type { MockScenarios } from '@/api/mock/scenarios'

const THEME_KEY = '4sfl_theme_v1'

function readInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    // ignore
  }
  return 'light'
}

export interface ToastItem {
  id: string
  tone: 'info' | 'success' | 'warning' | 'danger'
  title: string
  description?: string
}

interface UiState {
  theme: 'light' | 'dark'
  sidebarCollapsed: boolean
  mobileDrawerOpen: boolean
  scenarios: MockScenarios
  toasts: ToastItem[]
  setTheme: (theme: 'light' | 'dark') => void
  toggleTheme: () => void
  toggleSidebar: () => void
  setMobileDrawerOpen: (open: boolean) => void
  patchScenarios: (patch: Partial<MockScenarios>) => void
  resetAllMock: () => void
  pushToast: (toast: Omit<ToastItem, 'id'>) => void
  dismissToast: (id: string) => void
}

export const useUiStore = create<UiState>((set) => ({
  theme: readInitialTheme(),
  sidebarCollapsed: false,
  mobileDrawerOpen: false,
  scenarios: getMockScenarios(),
  toasts: [],

  setTheme: (theme) => {
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // ignore
    }
    document.documentElement.classList.toggle('dark', theme === 'dark')
    set({ theme })
  },

  toggleTheme: () =>
    set((state) => {
      const next = state.theme === 'dark' ? 'light' : 'dark'
      try {
        localStorage.setItem(THEME_KEY, next)
      } catch {
        // ignore
      }
      document.documentElement.classList.toggle('dark', next === 'dark')
      return { theme: next }
    }),

  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setMobileDrawerOpen: (open) => set({ mobileDrawerOpen: open }),

  patchScenarios: (patch) => {
    const next = updateMockScenarios(patch)
    if (patch.simulateExpiredMediaOnce !== undefined) {
      resetExpiredTriggerCache()
    }
    set({ scenarios: next })
  },

  resetAllMock: () => {
    resetMockDb()
    resetExpiredTriggerCache()
    const next = updateMockScenarios({
      emptyCourses: false,
      emptyDashboard: false,
      forceForbidden: false,
      simulateExpiredMediaOnce: false,
      simulateNetworkError: false,
      longTitlesStress: false,
      persona: 'owner',
    })
    set({ scenarios: next })
  },

  pushToast: (toast) => {
    const id = crypto.randomUUID()
    set((state) => ({ toasts: [...state.toasts.slice(-3), { ...toast, id }] }))
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }))
    }, 4000)
  },

  dismissToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}))

