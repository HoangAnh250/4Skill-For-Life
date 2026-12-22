import { useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  Mic,
  MicOff,
  RefreshCw,
  Square,
  UploadCloud,
} from 'lucide-react'
import { learningService } from '@/api/service'
import type { Question } from '@/api/types'
import { formatClock } from '@/lib/format'
import { Badge, Button } from '@/components/ui/Primitives'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

function parseTagNumber(tags: string[], prefix: string, fallback: number, allowZero = false): number {
  const hit = tags.find((t) => t.startsWith(prefix))
  if (!hit) return fallback
  const n = Number(hit.slice(prefix.length))
  return Number.isFinite(n) && (allowZero ? n >= 0 : n > 0) ? n : fallback
}

/** Interactive Speaking Recorder inside ExamAttemptPage (saves assetId into Answer) */
export function ExamSpeakingRecorder({
  question,
  savedAssetId,
  onUploadedAsset,
}: {
  question: Question
  savedAssetId?: string
  onUploadedAsset: (assetId: string) => void
}) {
  // C04: Prefer explicit v1.1 fields using ?? so prepSeconds: 0 is preserved!
  const prepTarget = question.prepSeconds ?? parseTagNumber(question.tags, 'prep:', 45, true)
  const respTarget = question.responseSeconds ?? parseTagNumber(question.tags, 'resp:', 30)

  const [prepCountdown, setPrepCountdown] = useState<number | null>(null)
  const [status, setStatus] = useState<'idle' | 'recording' | 'recorded' | 'denied'>('idle')
  const [micError, setMicError] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [uploading, setUploading] = useState(false)

  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const pushToast = useUiStore((s) => s.pushToast)

  useEffect(() => {
    setPrepCountdown(null)
    setStatus('idle')
    setMicError(null)
    setElapsed(0)
    setBlob(null)
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
  }, [question.id])

  useEffect(() => {
    if (prepCountdown === null) return
    if (prepCountdown <= 0) {
      setPrepCountdown(null)
      pushToast({
        tone: 'info',
        title: 'Hết giờ chuẩn bị',
        description: `Bắt đầu ghi âm câu trả lời (${respTarget}s).`,
      })
      void startRecording()
      return
    }
    const id = window.setTimeout(() => setPrepCountdown((s) => (s !== null ? s - 1 : null)), 1000)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prepCountdown])

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
    }
  }, [])

  const startRecording = async () => {
    setMicError(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('denied')
      setMicError('Trình duyệt hiện tại không hỗ trợ ghi âm trực tiếp qua micro.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const rec = new MediaRecorder(stream)
      chunksRef.current = []
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const recordedBlob = new Blob(chunksRef.current, { type: 'audio/webm' })
        setBlob(recordedBlob)
        setAudioUrl(URL.createObjectURL(recordedBlob))
        setStatus('recorded')
      }
      recorderRef.current = rec
      rec.start()
      setElapsed(0)
      setStatus('recording')
      timerRef.current = window.setInterval(() => setElapsed((s) => s + 1), 1000)
    } catch {
      setStatus('denied')
      setMicError(
        'Chưa được cấp quyền Micro. Đề bài vẫn giữ nguyên — bạn có thể cấp quyền lại hoặc dùng bản ghi mô phỏng để kiểm thử nộp đề.',
      )
    }
  }

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop()
    }
  }

  const handleSaveRecording = async (targetBlob?: Blob) => {
    const fileBlob = targetBlob ?? blob
    if (!fileBlob) return
    setUploading(true)
    try {
      const upload = await learningService.preparePrivateUpload(
        {
          displayName: `Exam Speaking ${question.id.slice(-4)}`,
          folderId: null,
          originalName: 'exam-speaking.webm',
          relativePath: 'exam-speaking.webm',
          mimeType: fileBlob.type || 'audio/webm',
          bytes: Math.max(24_000, fileBlob.size),
        },
        'recording',
      )
      const asset = await learningService.finishUpload(upload.id)
      onUploadedAsset(asset.id)
      pushToast({ tone: 'success', title: 'Đã lưu bản ghi Speaking vào câu trả lời' })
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
    <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <Badge tone="brand">
          ETS Speaking · Chuẩn bị {prepTarget}s / Nói {respTarget}s
        </Badge>
        {savedAssetId && (
          <Badge tone="success">
            <CheckCircle2 className="h-3.5 w-3.5" /> Đã đính kèm bản ghi
          </Badge>
        )}
      </div>

      {status === 'denied' && micError && (
        <div className="rounded-2xl border border-[var(--status-warning)] bg-[var(--status-warning-bg)] p-3.5 text-xs text-[var(--status-warning)] space-y-2">
          <p className="flex items-center gap-1.5 font-bold">
            <MicOff className="h-4 w-4 shrink-0" />
            {micError}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => void startRecording()}>
              <RefreshCw className="h-3.5 w-3.5" /> Thử cấp quyền micro lại
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const mockBlob = new Blob(['mock-exam-speaking'], { type: 'audio/webm' })
                setBlob(mockBlob)
                setElapsed(respTarget)
                setStatus('recorded')
                void handleSaveRecording(mockBlob)
              }}
            >
              Ghi âm mô phỏng & Lưu ngay
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-col items-center gap-3 py-2 text-center">
        <div
          className={cn(
            'flex h-14 w-14 items-center justify-center rounded-full',
            status === 'recording'
              ? 'bg-[var(--status-danger)] text-white animate-pulse'
              : 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]',
          )}
        >
          <Mic className="h-6 w-6" />
        </div>

        <p className="font-mono-num text-xl font-bold text-[var(--text-primary)]">
          {prepCountdown !== null ? (
            <span className="text-[var(--status-warning)]">
              Chuẩn bị: {formatClock(prepCountdown)}
            </span>
          ) : (
            <span>
              {formatClock(elapsed)}{' '}
              <span className="text-xs font-medium text-[var(--text-muted)]">
                / {formatClock(respTarget)}
              </span>
            </span>
          )}
        </p>

        <div className="flex flex-wrap justify-center gap-2">
          {prepCountdown !== null ? (
            <Button size="sm" variant="outline" onClick={() => setPrepCountdown(null)}>
              Hủy chuẩn bị
            </Button>
          ) : status === 'recording' ? (
            <Button size="sm" variant="danger" onClick={stopRecording}>
              <Square className="h-3.5 w-3.5 fill-current" /> Dừng ghi âm
            </Button>
          ) : (
            <>
              {prepTarget > 0 && (
                <Button size="sm" variant="secondary" onClick={() => setPrepCountdown(prepTarget)}>
                  <Clock className="h-3.5 w-3.5" /> Chuẩn bị {prepTarget}s → Tự ghi
                </Button>
              )}
              <Button size="sm" onClick={() => void startRecording()}>
                <Mic className="h-3.5 w-3.5" /> {savedAssetId ? 'Ghi lại' : 'Ghi âm ngay'}
              </Button>
            </>
          )}
        </div>
      </div>

      {status === 'recorded' && (
        <div className="space-y-2.5 border-t border-[var(--border-default)] pt-3">
          {audioUrl && <audio controls src={audioUrl} className="w-full" />}
          <Button
            size="sm"
            variant="secondary"
            className="w-full justify-center"
            disabled={uploading}
            onClick={() => void handleSaveRecording()}
          >
            <UploadCloud className="h-4 w-4" />
            {uploading ? 'Đang tải bản ghi...' : 'Lưu bản ghi vào đề thi'}
          </Button>
        </div>
      )}
    </div>
  )
}

/** Interactive Writing Editor inside ExamAttemptPage with live word count */
export function ExamWritingEditor({
  question,
  value,
  onChange,
  onBlurSave,
}: {
  question: Question
  value: string
  onChange: (next: string) => void
  onBlurSave: () => void
}) {
  // C04: Prefer explicit minWords using ?? (supports 0 = no minimum word target)
  const minWords = question.minWords ?? parseTagNumber(question.tags, 'minWords:', 60, true)
  const wordCount = value.trim() ? value.trim().split(/\s+/).length : 0

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs">
        <Badge tone="brand">ETS Writing · Soạn thảo trực tiếp</Badge>
        <span
          className={cn(
            'font-mono-num font-semibold',
            wordCount >= minWords ? 'text-[var(--status-success)]' : 'text-[var(--text-muted)]',
          )}
        >
          {wordCount} / ~{minWords} từ
        </span>
      </div>

      <textarea
        rows={8}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlurSave}
        placeholder="Nhập câu trả lời Writing của bạn tại đây (tự động lưu nháp khi rời ô nhập)..."
        className="font-reading w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 text-[15px] leading-relaxed text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
      />
    </div>
  )
}

