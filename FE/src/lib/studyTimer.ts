import { useCallback, useEffect, useRef } from 'react'

const IDLE_TIMEOUT_MS = 60_000
const MAX_CHECKPOINT_SECONDS = 120

export interface ActiveStudyTimerOptions {
  /** Whether counting is currently enabled */
  enabled?: boolean
  /**
   * When true (e.g. active audio playback), keeps counting even when document.hidden
   * (per GEMINI.md 4.8). For flashcards/reading leave false so hidden tabs pause immediately.
   */
  allowBackgroundMedia?: boolean
  /** Callback invoked periodically (~60s) when accumulated active seconds >= flushIntervalSeconds */
  onPeriodicFlush?: (elapsedSeconds: number, eventId: string) => void | Promise<void>
  /** Periodic flush threshold in seconds (default 60, always <= 120) */
  flushIntervalSeconds?: number
}

export interface ActiveStudyTimerHandle {
  /** Consume accumulated active seconds clamped to [0, 120] and return them */
  consumeSeconds: () => number
  /** Peek current accumulated active seconds without resetting */
  peekSeconds: () => number
  /** Return elapsed seconds to the accumulator (e.g. if a network request failed) */
  restoreSeconds: (seconds: number) => void
  /** Reset accumulated seconds to 0 */
  reset: () => void
  /** Mark user activity explicitly (e.g. audio timeupdate) */
  touchActivity: () => void
}

/**
 * Real active study timer compliant with API v1.1.0 C06 & C07:
 * - Counts real wall-clock active seconds (never fixed 5s/30s constants).
 * - Automatically pauses when tab is hidden (unless allowBackgroundMedia is true)
 *   or when no user interaction occurs for > 60 seconds.
 * - Caps every single checkpoint flush at 120 seconds per OpenAPI Checkpoint.elapsedSeconds.
 */
export function useActiveStudyTimer(options: ActiveStudyTimerOptions = {}): ActiveStudyTimerHandle {
  const {
    enabled = true,
    allowBackgroundMedia = false,
    onPeriodicFlush,
    flushIntervalSeconds = 60,
  } = options

  const accumulatedMsRef = useRef(0)
  const lastTickRef = useRef(Date.now())
  const lastActivityRef = useRef(Date.now())
  const allowBgRef = useRef(allowBackgroundMedia)
  const onFlushRef = useRef(onPeriodicFlush)
  const flushingRef = useRef(false)
  const pendingEventIdRef = useRef<string | null>(null)

  allowBgRef.current = allowBackgroundMedia
  onFlushRef.current = onPeriodicFlush

  const touchActivity = useCallback(() => {
    lastActivityRef.current = Date.now()
  }, [])

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return
    lastTickRef.current = Date.now()
    lastActivityRef.current = Date.now()

    const onUserInteract = () => {
      lastActivityRef.current = Date.now()
    }

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'mousemove',
      'touchstart',
      'wheel',
    ]
    events.forEach((ev) => window.addEventListener(ev, onUserInteract, { passive: true }))

    const interval = window.setInterval(() => {
      const now = Date.now()
      const dt = Math.min(2000, Math.max(0, now - lastTickRef.current))
      lastTickRef.current = now

      const isHidden = typeof document !== 'undefined' && document.hidden
      const isIdle = now - lastActivityRef.current > IDLE_TIMEOUT_MS

      const shouldCount = allowBgRef.current || (!isHidden && !isIdle)
      if (shouldCount) {
        accumulatedMsRef.current += dt
      }

      const thresholdSec = Math.min(MAX_CHECKPOINT_SECONDS, Math.max(15, flushIntervalSeconds))
      if (
        onFlushRef.current &&
        !flushingRef.current &&
        accumulatedMsRef.current >= thresholdSec * 1000
      ) {
        const secs = Math.min(MAX_CHECKPOINT_SECONDS, Math.floor(accumulatedMsRef.current / 1000))
        if (secs > 0) {
          accumulatedMsRef.current -= secs * 1000
          const evId = pendingEventIdRef.current ?? crypto.randomUUID()
          pendingEventIdRef.current = evId
          flushingRef.current = true
          Promise.resolve(onFlushRef.current(secs, evId))
            .then(() => {
              pendingEventIdRef.current = null
            })
            .catch(() => {
              // Restore unacknowledged seconds; keep pendingEventIdRef for idempotent retry
              accumulatedMsRef.current += secs * 1000
            })
            .finally(() => {
              flushingRef.current = false
            })
        }
      }
    }, 1000)

    return () => {
      window.clearInterval(interval)
      events.forEach((ev) => window.removeEventListener(ev, onUserInteract))
    }
  }, [enabled, flushIntervalSeconds])

  const peekSeconds = useCallback(() => {
    return Math.min(MAX_CHECKPOINT_SECONDS, Math.floor(accumulatedMsRef.current / 1000))
  }, [])

  const consumeSeconds = useCallback(() => {
    const secs = Math.min(MAX_CHECKPOINT_SECONDS, Math.floor(accumulatedMsRef.current / 1000))
    accumulatedMsRef.current = Math.max(0, accumulatedMsRef.current - secs * 1000)
    return secs
  }, [])

  const restoreSeconds = useCallback((seconds: number) => {
    if (seconds > 0) {
      accumulatedMsRef.current += seconds * 1000
    }
  }, [])

  const reset = useCallback(() => {
    accumulatedMsRef.current = 0
    lastTickRef.current = Date.now()
    lastActivityRef.current = Date.now()
    pendingEventIdRef.current = null
  }, [])

  return {
    consumeSeconds,
    peekSeconds,
    restoreSeconds,
    reset,
    touchActivity,
  }
}
