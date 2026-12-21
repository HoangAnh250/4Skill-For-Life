import { create } from 'zustand'

/**
 * Single-active-audio controller (SCREENS.md: "Chỉ một audio phát tại một thời điểm",
 * và khi gặp lỗi 403 thì dừng phát ngay lập tức).
 */
interface MediaState {
  activeAudioId: string | null
  activeTitle: string | null
  isPlaying: boolean
  currentSeconds: number
  durationSeconds: number
  playbackRate: number
  selectTrack: (audioId: string, title: string, durationSeconds?: number, autoPlay?: boolean) => void
  togglePlay: () => void
  pause: () => void
  stopAll: () => void
  seekTo: (seconds: number) => void
  tick: (deltaSeconds: number) => void
  setPlaybackRate: (rate: number) => void
}

export const useMediaStore = create<MediaState>((set) => ({
  activeAudioId: null,
  activeTitle: null,
  isPlaying: false,
  currentSeconds: 0,
  durationSeconds: 48,
  playbackRate: 1,

  selectTrack: (audioId, title, durationSeconds = 48, autoPlay = true) =>
    set((state) => {
      if (state.activeAudioId === audioId) {
        return { isPlaying: autoPlay }
      }
      return {
        activeAudioId: audioId,
        activeTitle: title,
        isPlaying: autoPlay,
        currentSeconds: 0,
        durationSeconds,
      }
    }),

  togglePlay: () => set((state) => ({ isPlaying: !state.isPlaying })),
  pause: () => set({ isPlaying: false }),
  stopAll: () =>
    set({
      activeAudioId: null,
      activeTitle: null,
      isPlaying: false,
      currentSeconds: 0,
    }),

  seekTo: (seconds) =>
    set((state) => ({
      currentSeconds: Math.max(0, Math.min(seconds, state.durationSeconds)),
    })),

  tick: (deltaSeconds) =>
    set((state) => {
      if (!state.isPlaying) return state
      const next = state.currentSeconds + deltaSeconds * state.playbackRate
      if (next >= state.durationSeconds) {
        return { currentSeconds: state.durationSeconds, isPlaying: false }
      }
      return { currentSeconds: next }
    }),

  setPlaybackRate: (rate) => set({ playbackRate: rate }),
}))

