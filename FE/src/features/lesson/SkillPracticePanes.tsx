import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Headphones,
  Layers,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  Send,
  Square,
  UploadCloud,
} from 'lucide-react'
import { learningService } from '@/api/service'
import type { Activity } from '@/api/types'
import { formatClock } from '@/lib/format'
import { useMediaStore } from '@/stores/useMediaStore'
import { useUiStore } from '@/stores/useUiStore'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { cn } from '@/lib/cn'

interface SkillPaneProps {
  activity: Activity
  courseId?: string
  runId?: string | null
  onStartActivity?: () => void
  onCompleteActivity?: () => void
}

async function ensureActiveAttempt(activity: Activity, courseId?: string, runId?: string | null) {
  let effectiveRunId = runId
  if (!effectiveRunId && courseId) {
    const run = await learningService.startRun(courseId, { kind: 'course', targetId: courseId })
    effectiveRunId = run.id
  }
  return learningService.startAttempt(activity.id, {
    runId: effectiveRunId ?? crypto.randomUUID(),
  })
}

/** ACT09 · Nghe điền từ / Chép chính tả (đổi đoạn nghe vẫn giữ bản nháp) */
export function DictationPane({
  activity,
  courseId,
  runId,
  onStartActivity,
  onCompleteActivity,
}: SkillPaneProps) {
  const resources = activity.resources ?? []
  const [segmentIdx, setSegmentIdx] = useState(0)
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const [saving, setSaving] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [attemptId, setAttemptId] = useState<string | null>(null)
  const pushToast = useUiStore((s) => s.pushToast)

  const {
    activeAudioId,
    isPlaying,
    currentSeconds,
    durationSeconds,
    playbackRate,
    selectTrack,
    togglePlay,
    seekTo,
    tick,
    setPlaybackRate,
  } = useMediaStore()

  const currentRes = resources[segmentIdx]
  const trackKey = currentRes?.assetId ?? `${activity.id}-seg-${segmentIdx}`
  const isCurrentActive = activeAudioId === trackKey

  useEffect(() => {
    if (!isPlaying || !isCurrentActive) return
    const timer = window.setInterval(() => tick(0.5), 500)
    return () => window.clearInterval(timer)
  }, [isPlaying, isCurrentActive, tick])

  const handleSaveDraft = async () => {
    setSaving(true)
    onStartActivity?.()
    try {
      let id = attemptId
      if (!id) {
        const att = await ensureActiveAttempt(activity, courseId, runId)
        id = att.id
        setAttemptId(id)
      }
      const answers = Object.entries(drafts).map(([idx, val]) => ({
        questionId: `00000000-0000-4000-8000-00000000039${Number(idx) + 1}`,
        values: val.trim() ? [val] : [],
      }))
      await learningService.saveAnswers(id, { answers })
      setSavedAt(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }))
      pushToast({ tone: 'success', title: 'Đã lưu bản nháp chép chính tả' })
    } catch (err) {
      pushToast({
        tone: 'danger',
        title: 'Chưa lưu được bản nháp',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="@container flex h-full flex-col overflow-y-auto p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge tone="brand">ACT09 · Nghe điền từ</Badge>
          <Badge tone="info">Chế độ mô phỏng</Badge>
        </div>
        {savedAt && (
          <span className="text-xs text-[var(--status-success)] font-medium">
            Đã lưu bản nháp lúc {savedAt}
          </span>
        )}
      </div>

      {/* Segment Switcher + Audio Controls */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {resources.map((res, idx) => (
            <button
              key={res.assetId ?? idx}
              type="button"
              onClick={() => {
                setSegmentIdx(idx)
                selectTrack(res.assetId ?? `${activity.id}-seg-${idx}`, res.title, 42 + idx * 8, true)
                onStartActivity?.()
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                idx === segmentIdx
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                  : 'border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)]',
              )}
            >
              <Headphones className="h-3.5 w-3.5" />
              {res.title}
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <input
            type="range"
            min={0}
            max={isCurrentActive ? durationSeconds : 42}
            step={0.5}
            value={isCurrentActive ? currentSeconds : 0}
            onChange={(e) => {
              if (!isCurrentActive && currentRes) {
                selectTrack(trackKey, currentRes.title, 42, false)
              }
              seekTo(Number(e.target.value))
            }}
            aria-label="Thanh phát đoạn nghe"
            className="w-full accent-[var(--brand-primary)] cursor-pointer"
          />
          <div className="flex justify-between font-mono-num text-xs text-[var(--text-muted)]">
            <span>{formatClock(isCurrentActive ? currentSeconds : 0)}</span>
            <span>{formatClock(isCurrentActive ? durationSeconds : 42)}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Button
              size="icon"
              variant="outline"
              aria-label="Tua lùi 3 giây"
              onClick={() => seekTo((isCurrentActive ? currentSeconds : 0) - 3)}
            >
              <RotateCcw className="h-4 w-4" />
            </Button>
            <Button
              size="sm"
              onClick={() => {
                if (!isCurrentActive && currentRes) {
                  selectTrack(trackKey, currentRes.title, 42, true)
                  onStartActivity?.()
                } else {
                  togglePlay()
                }
              }}
            >
              {isCurrentActive && isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  Tạm dừng
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Nghe đoạn này
                </>
              )}
            </Button>
            <Button
              size="icon"
              variant="outline"
              aria-label="Tua tới 3 giây"
              onClick={() => seekTo((isCurrentActive ? currentSeconds : 0) + 3)}
            >
              <RotateCw className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex items-center gap-1">
            {[0.75, 1, 1.25].map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setPlaybackRate(rate)}
                className={cn(
                  'font-mono-num rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer',
                  playbackRate === rate
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                    : 'border-[var(--border-default)] text-[var(--text-secondary)]',
                )}
              >
                {rate}x
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Dictation Draft Area */}
      <Card className="flex-1 p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <label htmlFor="dictation-draft" className="text-sm font-bold text-[var(--text-primary)]">
            Bản chép chính tả — {currentRes?.title ?? 'Đoạn hiện tại'}
          </label>
          <span className="text-xs text-[var(--text-muted)]">
            Đổi đoạn nghe không làm mất nội dung đang nhập
          </span>
        </div>

        <textarea
          id="dictation-draft"
          rows={7}
          value={drafts[segmentIdx] ?? ''}
          onChange={(e) => setDrafts((prev) => ({ ...prev, [segmentIdx]: e.target.value }))}
          placeholder="Nhập những gì bạn nghe được... (VD: 1. The man is holding a briefcase...)"
          className="font-reading w-full flex-1 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 text-[15px] leading-relaxed text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="secondary" size="sm" disabled={saving} onClick={handleSaveDraft}>
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Đang lưu...' : 'Lưu bản nháp'}
          </Button>
          {onCompleteActivity && (
            <Button size="sm" onClick={onCompleteActivity}>
              <CheckCircle2 className="h-3.5 w-3.5" />
              {activity.completed ? 'Đã hoàn thành' : 'Hoàn thành luyện nghe'}
            </Button>
          )}
        </div>
      </Card>
    </div>
  )
}

/** ACT11 · Speaking ghi âm (chỉ xin quyền mic khi bấm ghi, giữ đề khi từ chối mic, đồng hồ 2 pha Prep → Response chuẩn ETS) */
const ETS_SPEAKING_PRESETS = [
  { id: 'q3-4', label: 'Q3–4 · Describe a Picture', prepSec: 45, respSec: 30 },
  { id: 'q1-2', label: 'Q1–2 · Read a Text Aloud', prepSec: 45, respSec: 45 },
  { id: 'q5-7', label: 'Q5–7 · Respond to Questions', prepSec: 3, respSec: 15 },
  { id: 'q8-10', label: 'Q8–10 · Info Schedule', prepSec: 45, respSec: 30 },
  { id: 'q11', label: 'Q11 · Express an Opinion', prepSec: 45, respSec: 60 },
] as const

export function SpeakingPane({
  activity,
  courseId,
  runId,
  onStartActivity,
  onCompleteActivity,
}: SkillPaneProps) {
  const [presetId, setPresetId] = useState<(typeof ETS_SPEAKING_PRESETS)[number]['id']>('q3-4')
  const [prepCountdown, setPrepCountdown] = useState<number | null>(null)
  const [micStatus, setMicStatus] = useState<'idle' | 'recording' | 'recorded' | 'denied'>('idle')
  const [micError, setMicError] = useState<string | null>(null)
  const [recordSeconds, setRecordSeconds] = useState(0)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadedAssetId, setUploadedAssetId] = useState<string | null>(null)

  const activePreset =
    ETS_SPEAKING_PRESETS.find((p) => p.id === presetId) ?? ETS_SPEAKING_PRESETS[0]

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const pushToast = useUiStore((s) => s.pushToast)

  useEffect(() => {
    if (prepCountdown === null) return
    if (prepCountdown <= 0) {
      setPrepCountdown(null)
      pushToast({
        tone: 'info',
        title: 'Hết giờ chuẩn bị (Preparation)',
        description: `Bắt đầu nói trong ${activePreset.respSec} giây theo chuẩn ETS.`,
      })
      void startRecording()
      return
    }
    const t = window.setTimeout(() => setPrepCountdown((s) => (s !== null ? s - 1 : null)), 1000)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prepCountdown])

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
      if (audioUrl) URL.revokeObjectURL(audioUrl)
    }
  }, [audioUrl])

  const startRecording = async () => {
    setMicError(null)
    onStartActivity?.()

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicStatus('denied')
      setMicError('Trình duyệt hiện tại không hỗ trợ ghi âm trực tiếp qua micro.')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      chunksRef.current = []

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
        setAudioBlob(blob)
        if (audioUrl) URL.revokeObjectURL(audioUrl)
        setAudioUrl(URL.createObjectURL(blob))
        setMicStatus('recorded')
      }

      mediaRecorderRef.current = recorder
      recorder.start()
      setRecordSeconds(0)
      setMicStatus('recording')
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1)
      }, 1000)
    } catch {
      setMicStatus('denied')
      setMicError(
        'Bạn đã từ chối quyền truy cập micro hoặc máy chưa gắn micro. Đề bài vẫn được giữ nguyên — bạn có thể cấp quyền lại trong biểu tượng ổ khóa trên thanh địa chỉ rồi thử lại.',
      )
    }
  }

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    }
  }

  const simulateRecording = () => {
    const fakeBlob = new Blob(['mock-speaking-audio'], { type: 'audio/webm' })
    setAudioBlob(fakeBlob)
    setAudioUrl(null)
    setRecordSeconds(18)
    setMicError(null)
    setMicStatus('recorded')
    pushToast({ tone: 'info', title: 'Đã tạo bản ghi âm mô phỏng (18 giây)' })
  }

  const handleUploadAndSave = async () => {
    if (!audioBlob) return
    setUploading(true)
    try {
      const upload = await learningService.preparePrivateUpload({
        displayName: `${activity.title} - Bản ghi Speaking`,
        folderId: null,
        originalName: 'speaking-recording.webm',
        relativePath: 'speaking-recording.webm',
        mimeType: audioBlob.type || 'audio/webm',
        bytes: Math.max(24_000, audioBlob.size),
      })
      const asset = await learningService.finishUpload(upload.id)
      const attempt = await ensureActiveAttempt(activity, courseId, runId)
      const qId = attempt.questions[0]?.id ?? '00000000-0000-4000-8000-000000000491'
      await learningService.saveAnswers(attempt.id, {
        answers: [{ questionId: qId, values: [], assetId: asset.id }],
      })
      setUploadedAssetId(asset.id)
      onCompleteActivity?.()
      pushToast({
        tone: 'success',
        title: 'Đã lưu bản ghi Speaking',
        description: 'Bản ghi cá nhân được lưu riêng tư (Chưa có điểm — chờ chấm từ BE).',
      })
    } catch (err) {
      pushToast({
        tone: 'danger',
        title: 'Không thể lưu bản ghi',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="@container flex h-full flex-col overflow-y-auto p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">ACT11 · Speaking ghi âm</Badge>
          <select
            value={presetId}
            onChange={(e) => {
              setPresetId(e.target.value as (typeof ETS_SPEAKING_PRESETS)[number]['id'])
              setPrepCountdown(null)
            }}
            aria-label="Chọn chuẩn thời gian ETS Speaking"
            className="h-8 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)]"
          >
            {ETS_SPEAKING_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} (Prep {p.prepSec}s / Nói {p.respSec}s)
              </option>
            ))}
          </select>
        </div>
        {uploadedAssetId ? (
          <Badge tone="success">Đã lưu bản ghi riêng tư</Badge>
        ) : (
          <Badge tone="info">Điểm: Chưa có điểm (chờ BE chấm)</Badge>
        )}
      </div>

      {/* Prompt Card (always kept visible even if mic is denied!) */}
      <Card className="p-6 space-y-2.5">
        <p className="text-xs font-bold uppercase tracking-wide text-[var(--brand-primary)]">
          Đề bài Speaking
        </p>
        <p className="font-reading text-lg font-semibold leading-relaxed text-[var(--text-primary)]">
          {activity.text || 'Describe a busy train station in your own words.'}
        </p>
        <p className="text-xs text-[var(--text-muted)]">
          Gợi ý TOEIC Speaking: Nêu tổng quan khung cảnh → Mô tả hành động người ở trung tâm → Chi tiết hậu cảnh (30–45 giây).
        </p>
      </Card>

      {/* Recorder Panel */}
      <Card className="p-6 flex flex-col items-center justify-center text-center space-y-4">
        {micStatus === 'denied' && micError && (
          <div className="w-full rounded-2xl border border-[var(--status-warning)] bg-[var(--status-warning-bg)] p-4 text-left text-xs text-[var(--status-warning)] space-y-2">
            <p className="flex items-center gap-1.5 font-bold">
              <MicOff className="h-4 w-4 shrink-0" />
              Chưa có quyền sử dụng Micro
            </p>
            <p>{micError}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button size="sm" variant="outline" onClick={() => void startRecording()}>
                <RefreshCw className="h-3.5 w-3.5" />
                Thử cấp quyền micro lại
              </Button>
              <Button size="sm" variant="secondary" onClick={simulateRecording}>
                Tạo bản ghi mô phỏng (Dev)
              </Button>
            </div>
          </div>
        )}

        <div
          className={cn(
            'flex h-16 w-16 items-center justify-center rounded-full transition-all',
            micStatus === 'recording'
              ? 'bg-[var(--status-danger)] text-white animate-pulse shadow-lg'
              : 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]',
          )}
        >
          <Mic className="h-7 w-7" />
        </div>

        <p className="font-mono-num text-2xl font-bold text-[var(--text-primary)]">
          {prepCountdown !== null ? (
            <span className="text-[var(--status-warning)]">
              Chuẩn bị: {formatClock(prepCountdown)}
            </span>
          ) : (
            <span>
              {formatClock(recordSeconds)}{' '}
              <span className="text-sm font-medium text-[var(--text-muted)]">
                / {formatClock(activePreset.respSec)}
              </span>
            </span>
          )}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {prepCountdown !== null ? (
            <Button variant="outline" size="lg" onClick={() => setPrepCountdown(null)}>
              Hủy đếm chuẩn bị
            </Button>
          ) : micStatus === 'recording' ? (
            <Button variant="danger" size="lg" onClick={stopRecording}>
              <Square className="h-4 w-4 fill-current" />
              Dừng ghi âm
            </Button>
          ) : (
            <>
              <Button
                variant="secondary"
                size="lg"
                onClick={() => setPrepCountdown(activePreset.prepSec)}
              >
                <Clock className="h-4 w-4" />
                Chuẩn bị {activePreset.prepSec}s → Tự ghi
              </Button>
              <Button size="lg" onClick={() => void startRecording()}>
                <Mic className="h-4 w-4" />
                {micStatus === 'recorded' ? 'Ghi âm lại ngay' : 'Ghi âm ngay'}
              </Button>
            </>
          )}
        </div>

        {micStatus === 'recorded' && (
          <div className="w-full max-w-md space-y-3 border-t border-[var(--border-default)] pt-4">
            {audioUrl ? (
              <audio controls src={audioUrl} className="w-full" />
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                Bản ghi mô phỏng sẵn sàng tải lên kho riêng tư ({formatClock(recordSeconds)}).
              </p>
            )}
            <Button
              variant="secondary"
              className="w-full justify-center"
              disabled={uploading}
              onClick={() => void handleUploadAndSave()}
            >
              <UploadCloud className="h-4 w-4" />
              {uploading ? 'Đang tải bản ghi...' : 'Lưu bản ghi vào bài làm'}
            </Button>
          </div>
        )}
      </Card>
    </div>
  )
}

/** ACT12 · Writing (giữ đề cạnh trình soạn, tự nhận dạng bài ETS 8p / 10p / 30p và dùng container query cho Split View) */
const ETS_WRITING_PRESETS = [
  {
    id: 'email',
    label: 'Q6–7 · Email Request (10 phút)',
    minutes: 10,
    targetWords: 100,
    placeholder: 'Dear Ms. Linh,\n\nThank you for letting me know about the schedule change...',
    criteriaTitle: 'Tiêu chí TOEIC Writing Email (Q6–7):',
    criteria: [
      'Lời chào & xác nhận yêu cầu đổi lịch lịch sự',
      'Đề xuất rõ ràng 2 khung giờ thay thế cụ thể',
      'Kết thư chuyên nghiệp (khuyến nghị 60–120 từ)',
    ],
  },
  {
    id: 'sentence',
    label: 'Q1–5 · Picture Sentence (8 phút)',
    minutes: 8,
    targetWords: 20,
    placeholder: 'Two colleagues are reviewing presentation slides on a laptop...',
    criteriaTitle: 'Tiêu chí TOEIC Writing Picture Sentence (Q1–5):',
    criteria: [
      'Viết đúng 1 câu hoàn chỉnh về ngữ pháp',
      'Sử dụng đủ cả 2 từ khóa cho trước (được chia thì/đổi thứ tự)',
      'Mô tả chính xác nội dung hình ảnh',
    ],
  },
  {
    id: 'essay',
    label: 'Q8 · Opinion Essay (30 phút)',
    minutes: 30,
    targetWords: 300,
    placeholder: 'In my opinion, allowing employees to work remotely two days a week significantly improves productivity...',
    criteriaTitle: 'Tiêu chí TOEIC Writing Opinion Essay (Q8):',
    criteria: [
      'Nêu rõ quan điểm đồng ý / không đồng ý ngay phần mở bài',
      'Triển khai 2–3 luận điểm kèm lý do & ví dụ thực tế cụ thể',
      'Kết bài tóm gọn rõ ràng (khuyến nghị tối thiểu 300 từ)',
    ],
  },
] as const

function detectWritingPreset(activity: Activity): (typeof ETS_WRITING_PRESETS)[number]['id'] {
  const src = `${activity.title} ${activity.text ?? ''}`.toLowerCase()
  if (src.includes('essay') || src.includes('q8') || src.includes('opinion') || src.includes('agree or disagree')) {
    return 'essay'
  }
  if (src.includes('picture') || src.includes('q1–5') || src.includes('q1-5')) {
    return 'sentence'
  }
  return 'email'
}

export function WritingPane({
  activity,
  courseId,
  runId,
  onStartActivity,
  onCompleteActivity,
}: SkillPaneProps) {
  const detectedPresetId = detectWritingPreset(activity)
  const initialPreset =
    ETS_WRITING_PRESETS.find((p) => p.id === detectedPresetId) ?? ETS_WRITING_PRESETS[0]

  const [presetId, setPresetId] =
    useState<(typeof ETS_WRITING_PRESETS)[number]['id']>(detectedPresetId)
  const [timerRunning, setTimerRunning] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState<number>(initialPreset.minutes * 60)
  const [content, setContent] = useState('')
  const [attemptId, setAttemptId] = useState<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [submitted, setSubmitted] = useState(false)
  const pushToast = useUiStore((s) => s.pushToast)

  useEffect(() => {
    const nextId = detectWritingPreset(activity)
    const nextPreset = ETS_WRITING_PRESETS.find((p) => p.id === nextId) ?? ETS_WRITING_PRESETS[0]
    setPresetId(nextId)
    setSecondsLeft(nextPreset.minutes * 60)
    setTimerRunning(false)
  }, [activity.id, activity.title, activity.text])

  const activePreset =
    ETS_WRITING_PRESETS.find((p) => p.id === presetId) ?? ETS_WRITING_PRESETS[0]

  useEffect(() => {
    if (!timerRunning || submitted) return
    if (secondsLeft <= 0) {
      setTimerRunning(false)
      pushToast({ tone: 'warning', title: 'Hết thời gian làm bài Writing theo chuẩn ETS!' })
      return
    }
    const id = window.setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000)
    return () => window.clearInterval(id)
  }, [timerRunning, secondsLeft, submitted, pushToast])

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0

  const persistDraft = async (isSubmit = false) => {
    setSaveStatus('saving')
    onStartActivity?.()
    try {
      let id = attemptId
      if (!id) {
        const att = await ensureActiveAttempt(activity, courseId, runId)
        id = att.id
        setAttemptId(id)
      }
      const qId = '00000000-0000-4000-8000-000000000492'
      const payload = { answers: [{ questionId: qId, values: content.trim() ? [content] : [] }] }
      if (isSubmit) {
        await learningService.submitAttempt(id, payload)
        setSubmitted(true)
        onCompleteActivity?.()
        pushToast({
          tone: 'success',
          title: 'Đã nộp bài Writing',
          description: 'Trạng thái điểm: Chưa có điểm (phần chấm phản hồi sẽ kết nối với BE).',
        })
      } else {
        await learningService.saveAnswers(id, payload)
      }
      setSaveStatus('saved')
    } catch (err) {
      setSaveStatus('error')
      pushToast({
        tone: 'danger',
        title: 'Không thể lưu bài viết',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    }
  }

  return (
    <div className="@container flex h-full flex-col overflow-y-auto p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">ACT12 · Writing</Badge>
          <select
            value={presetId}
            onChange={(e) => {
              const next = ETS_WRITING_PRESETS.find((p) => p.id === e.target.value) ?? ETS_WRITING_PRESETS[0]
              setPresetId(next.id)
              setSecondsLeft(next.minutes * 60)
              setTimerRunning(false)
            }}
            aria-label="Chọn chuẩn thời gian ETS Writing"
            className="h-8 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)]"
          >
            {ETS_WRITING_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant={timerRunning ? 'secondary' : 'outline'}
            onClick={() => setTimerRunning((v) => !v)}
          >
            <Clock className="h-3.5 w-3.5" />
            <span className="font-mono-num">{formatClock(secondsLeft)}</span>
            <span>{timerRunning ? '· Tạm dừng' : '· Bấm giờ'}</span>
          </Button>
          {submitted && <Badge tone="info">Đã nộp · Chưa có điểm</Badge>}
        </div>
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          {saveStatus === 'saving' && 'Đang lưu bản nháp...'}
          {saveStatus === 'saved' && 'Đã lưu bản nháp'}
          {saveStatus === 'error' && (
            <span className="inline-flex items-center gap-1 text-[var(--status-danger)]">
              <AlertCircle className="h-3.5 w-3.5" /> Lỗi lưu — thử lại
            </span>
          )}
        </span>
      </div>

      {/* Adaptive Prompt + Editor: stacks cleanly in Split View, side-by-side when wide (@3xl) */}
      <div className="grid flex-1 grid-cols-1 gap-4 @3xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <Card className="p-5 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--brand-primary)]">
            Yêu cầu bài viết
          </p>
          <p className="font-reading text-base font-semibold leading-relaxed text-[var(--text-primary)]">
            {activity.text || 'A client asks to move a meeting. Suggest two available times.'}
          </p>
          <div className="rounded-2xl bg-[var(--bg-canvas)] p-3.5 text-xs text-[var(--text-secondary)] space-y-1">
            <p className="font-semibold text-[var(--text-primary)]">{activePreset.criteriaTitle}</p>
            <ul className="list-disc pl-4 space-y-0.5">
              {activePreset.criteria.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        </Card>

        <Card className="p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label htmlFor={`writing-editor-${activity.id}`} className="font-bold text-[var(--text-primary)]">
              Trình soạn thảo
            </label>
            <span className="font-mono-num text-[var(--text-muted)]">
              {wordCount} / ~{activePreset.targetWords} từ khuyến nghị
            </span>
          </div>

          <textarea
            id={`writing-editor-${activity.id}`}
            rows={10}
            value={content}
            disabled={submitted}
            onChange={(e) => setContent(e.target.value)}
            onBlur={() => {
              if (content.trim() && !submitted) void persistDraft(false)
            }}
            placeholder={activePreset.placeholder}
            className="font-reading flex-1 min-h-[220px] w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 text-[15px] leading-relaxed text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none disabled:opacity-70"
          />

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <Button
              variant="outline"
              size="sm"
              disabled={submitted || saveStatus === 'saving'}
              onClick={() => void persistDraft(false)}
            >
              <Save className="h-3.5 w-3.5" />
              Lưu nháp
            </Button>
            <Button
              size="sm"
              disabled={submitted || !content.trim() || saveStatus === 'saving'}
              onClick={() => void persistDraft(true)}
            >
              <Send className="h-3.5 w-3.5" />
              {submitted ? 'Đã nộp bài' : 'Nộp bài Writing'}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  )
}

/** Quick Launch Card inside Lesson Player for ACT08 Flashcard and ACT14/ACT07 Exam */
export function InteractiveActivityLaunchPane({
  activity,
  courseId,
  runId,
}: SkillPaneProps) {
  const navigate = useNavigate()
  const [starting, setStarting] = useState(false)
  const pushToast = useUiStore((s) => s.pushToast)

  const handleStartExam = async () => {
    setStarting(true)
    try {
      const attempt = await ensureActiveAttempt(activity, courseId, runId)
      navigate(`/attempts/${attempt.id}`)
    } catch (err) {
      pushToast({
        tone: 'danger',
        title: 'Không thể mở phòng làm đề',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    } finally {
      setStarting(false)
    }
  }

  if (activity.type === 'ACT08') {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <Card className="max-w-lg p-8 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
            <Layers className="h-7 w-7" />
          </div>
          <Badge tone="brand">ACT08 · Flashcard SRS</Badge>
          <h3 className="text-xl font-bold text-[var(--text-primary)]">{activity.title}</h3>
          <p className="text-sm text-[var(--text-secondary)]">
            Luyện lật thẻ bằng phím Space, nghe phát âm và tự đánh giá 4 mức độ ghi nhớ cách quãng.
          </p>
          <Link to={`/flashcards/${activity.id}`} className="inline-block">
            <Button size="lg">
              Mở chế độ ôn Flashcard
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex h-full items-center justify-center p-6">
      <Card className="max-w-lg p-8 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
          <ClipboardCheck className="h-7 w-7" />
        </div>
        <Badge tone="brand">{activity.type === 'ACT14' ? 'ACT14 · Mini Test / Exam' : 'ACT07 · Quiz'}</Badge>
        <h3 className="text-xl font-bold text-[var(--text-primary)]">{activity.title}</h3>
        <p className="text-sm text-[var(--text-secondary)]">
          Làm bài trong không gian tập trung có đoạn văn chung, bảng chuyển câu kiểu Study4, tự lưu bản nháp và chữa đề chi tiết sau khi nộp.
        </p>
        <Button size="lg" disabled={starting} onClick={() => void handleStartExam()}>
          {starting ? 'Đang vào phòng làm đề...' : 'Vào phòng làm đề ngay'}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </Card>
    </div>
  )
}

