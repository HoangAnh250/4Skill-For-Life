import { create } from 'zustand'

/**
 * Single-active-audio controller (SCREENS.md: "Chỉ một audio phát tại một thời điểm",
 * và khi gặp lỗi 403 thì dừng phát ngay lập tức).
 * Giữ mốc phát (positionsByAssetId) theo từng assetId để chuyển tab / chuyển bài không mất mốc.
 */
interface MediaState {
  activeAudioId: string | null
  activeTitle: string | null
  isPlaying: boolean
  currentSeconds: number
  durationSeconds: number
  playbackRate: number
  positionsByAssetId: Record<string, number>
  durationsByAssetId: Record<string, number>
  selectTrack: (audioId: string, title: string, durationSeconds?: number, autoPlay?: boolean) => void
  setTrackPosition: (audioId: string, seconds: number, durationSeconds?: number) => void
  setPlaying: (playing: boolean) => void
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
  positionsByAssetId: {},
  durationsByAssetId: {},

  selectTrack: (audioId, title, durationSeconds = 48, autoPlay = true) =>
    set((state) => {
      const nextPositions = { ...state.positionsByAssetId }
      if (state.activeAudioId) {
        nextPositions[state.activeAudioId] = state.currentSeconds
      }

      const knownDuration = state.durationsByAssetId[audioId] ?? durationSeconds
      if (state.activeAudioId === audioId) {
        return {
          isPlaying: autoPlay,
          positionsByAssetId: nextPositions,
        }
      }

      const savedPos = nextPositions[audioId] ?? 0
      const restoredPos = savedPos >= knownDuration - 0.5 ? 0 : savedPos

      return {
        activeAudioId: audioId,
        activeTitle: title,
        isPlaying: autoPlay,
        currentSeconds: restoredPos,
        durationSeconds: knownDuration,
        positionsByAssetId: nextPositions,
        durationsByAssetId: {
          ...state.durationsByAssetId,
          [audioId]: knownDuration,
        },
      }
    }),

  setTrackPosition: (audioId, seconds, durationSeconds) =>
    set((state) => {
      const nextDur =
        durationSeconds && Number.isFinite(durationSeconds) && durationSeconds > 0
          ? durationSeconds
          : (state.durationsByAssetId[audioId] ?? state.durationSeconds)
      const clamped = Math.max(0, Math.min(seconds, nextDur))
      const isCurrent = state.activeAudioId === audioId
      return {
        currentSeconds: isCurrent ? clamped : state.currentSeconds,
        durationSeconds: isCurrent ? nextDur : state.durationSeconds,
        positionsByAssetId: {
          ...state.positionsByAssetId,
          [audioId]: clamped,
        },
        durationsByAssetId: {
          ...state.durationsByAssetId,
          [audioId]: nextDur,
        },
      }
    }),

  setPlaying: (playing) => set({ isPlaying: playing }),
  togglePlay: () => set((state) => ({ isPlaying: !state.isPlaying })),
  pause: () =>
    set((state) => ({
      isPlaying: false,
      positionsByAssetId: state.activeAudioId
        ? { ...state.positionsByAssetId, [state.activeAudioId]: state.currentSeconds }
        : state.positionsByAssetId,
    })),

  stopAll: () =>
    set((state) => ({
      activeAudioId: null,
      activeTitle: null,
      isPlaying: false,
      currentSeconds: 0,
      positionsByAssetId: state.activeAudioId
        ? { ...state.positionsByAssetId, [state.activeAudioId]: state.currentSeconds }
        : state.positionsByAssetId,
    })),

  seekTo: (seconds) =>
    set((state) => {
      const clamped = Math.max(0, Math.min(seconds, state.durationSeconds))
      return {
        currentSeconds: clamped,
        positionsByAssetId: state.activeAudioId
          ? { ...state.positionsByAssetId, [state.activeAudioId]: clamped }
          : state.positionsByAssetId,
      }
    }),

  tick: (deltaSeconds) =>
    set((state) => {
      if (!state.isPlaying) return state
      const next = state.currentSeconds + deltaSeconds * state.playbackRate
      if (next >= state.durationSeconds) {
        return {
          currentSeconds: state.durationSeconds,
          isPlaying: false,
          positionsByAssetId: state.activeAudioId
            ? { ...state.positionsByAssetId, [state.activeAudioId]: state.durationSeconds }
            : state.positionsByAssetId,
        }
      }
      return {
        currentSeconds: next,
        positionsByAssetId: state.activeAudioId
          ? { ...state.positionsByAssetId, [state.activeAudioId]: next }
          : state.positionsByAssetId,
      }
    }),

  setPlaybackRate: (rate) => set({ playbackRate: rate }),
}))
