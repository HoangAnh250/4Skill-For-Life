import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  Bookmark,
  Check,
  Edit3,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { learningService } from '@/api/service'
import type { Mark } from '@/api/types'
import { formatClock } from '@/lib/format'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

const KIND_FILTERS: Array<{ id: Mark['kind'] | 'all'; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'note', label: 'Ghi chú' },
  { id: 'bookmark', label: 'Đánh dấu' },
  { id: 'review', label: 'Cần ôn' },
  { id: 'difficult', label: 'Đoạn khó nghe' },
  { id: 'highlight', label: 'Highlight' },
  { id: 'later', label: 'Xem sau' },
]

function kindBadge(kind: Mark['kind']) {
  switch (kind) {
    case 'difficult':
      return { label: 'Đoạn khó nghe', tone: 'danger' as const }
    case 'review':
      return { label: 'Cần ôn lại', tone: 'warning' as const }
    case 'bookmark':
      return { label: 'Đánh dấu', tone: 'brand' as const }
    case 'highlight':
      return { label: 'Highlight', tone: 'secondary' as const }
    case 'later':
      return { label: 'Xem sau', tone: 'info' as const }
    default:
      return { label: 'Ghi chú', tone: 'neutral' as const }
  }
}

function buildJumpUrl(mark: Mark): string {
  const params = new URLSearchParams()
  if (mark.activityId) params.set('activityId', mark.activityId)
  if (mark.page) params.set('page', String(mark.page))
  if (mark.resourceIndex !== undefined) params.set('resourceIndex', String(mark.resourceIndex))
  const qs = params.toString()
  return `/lessons/${mark.lessonId}${qs ? `?${qs}` : ''}`
}

export function MarksPage() {
  const [kind, setKind] = useState<Mark['kind'] | 'all'>('all')
  const [query, setQuery] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editBody, setEditBody] = useState('')
  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const marksQuery = useQuery({
    queryKey: ['marks', 'all'],
    queryFn: () => learningService.listMarks(),
  })

  const updateMutation = useMutation({
    mutationFn: ({ mark, body }: { mark: Mark; body: string }) =>
      learningService.updateMark(mark.id, {
        kind: mark.kind,
        lessonId: mark.lessonId,
        activityId: mark.activityId,
        resourceIndex: mark.resourceIndex,
        startMs: mark.startMs,
        endMs: mark.endMs,
        page: mark.page,
        quote: mark.quote,
        body,
        labels: mark.labels,
      }),
    onSuccess: () => {
      setEditingId(null)
      void queryClient.invalidateQueries({ queryKey: ['marks'] })
      pushToast({ tone: 'success', title: 'Đã cập nhật ghi chú' })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => learningService.deleteMark(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['marks'] })
      pushToast({ tone: 'info', title: 'Đã xóa mục đánh dấu' })
    },
  })

  if (marksQuery.isLoading) return <PageSkeleton cards={3} />
  if (marksQuery.isError) {
    return (
      <ErrorState
        message={marksQuery.error instanceof Error ? marksQuery.error.message : 'Không thể tải danh sách đã đánh dấu.'}
        onRetry={() => void marksQuery.refetch()}
      />
    )
  }

  const allMarks = marksQuery.data ?? []
  const filtered = allMarks.filter((m) => {
    if (kind !== 'all' && m.kind !== kind) return false
    if (query.trim()) {
      const q = query.trim().toLowerCase()
      const hitBody = (m.body ?? '').toLowerCase().includes(q)
      const hitQuote = (m.quote ?? '').toLowerCase().includes(q)
      const hitLabel = m.labels.some((l) => l.toLowerCase().includes(q))
      return hitBody || hitQuote || hitLabel
    }
    return true
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Ghi chú & Mục đã đánh dấu ({allMarks.length})
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Tìm lại nhanh ghi chú, trang PDF, đoạn audio khó nghe và bấm để mở về đúng vị trí trong bài học.
        </p>
      </div>

      {/* Filter Bar */}
      <Card className="p-4 space-y-3">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm trong nội dung ghi chú hoặc nhãn (#part 1)..."
            aria-label="Tìm ghi chú"
            className="h-10 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] pl-10 pr-4 text-sm text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {KIND_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setKind(f.id)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                kind === f.id
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="h-6 w-6 text-[var(--brand-primary)]" />}
          title="Chưa có ghi chú nào phù hợp"
          description="Khi học bài, bạn có thể tạo ghi chú gắn trang PDF hoặc mốc audio trong cột Ghi chú bên phải."
          action={
            <Link to="/lessons/00000000-0000-4000-8000-000000000004">
              <Button variant="secondary">Mở bài Day 01 để ghi chú</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((mark) => {
            const kb = kindBadge(mark.kind)
            const isEditing = editingId === mark.id
            return (
              <Card key={mark.id} interactive className="p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={kb.tone}>{kb.label}</Badge>
                      {mark.page && (
                        <Badge tone="neutral" className="font-mono-num">
                          Trang {mark.page}
                        </Badge>
                      )}
                      {mark.startMs !== undefined && (
                        <Badge tone="neutral" className="font-mono-num">
                          Mốc {formatClock(Math.floor(mark.startMs / 1000))}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(mark.id)
                          setEditBody(mark.body ?? '')
                        }}
                        aria-label="Sửa ghi chú"
                        className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMutation.mutate(mark.id)}
                        aria-label="Xóa ghi chú"
                        className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        rows={3}
                        value={editBody}
                        onChange={(e) => setEditBody(e.target.value)}
                        className="w-full rounded-2xl border border-[var(--brand-primary)] bg-[var(--bg-canvas)] p-3 text-sm text-[var(--text-primary)]"
                      />
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                          <X className="h-3.5 w-3.5" /> Hủy
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => updateMutation.mutate({ mark, body: editBody })}
                        >
                          <Check className="h-3.5 w-3.5" /> Lưu
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap">
                      {mark.body || mark.quote || 'Mục đã đánh dấu'}
                    </p>
                  )}

                  {mark.labels.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {mark.labels.map((lb) => (
                        <Badge key={lb} tone="neutral">
                          #{lb}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border-t border-[var(--border-default)] pt-3 flex justify-end">
                  <Link to={buildJumpUrl(mark)}>
                    <Button size="sm" variant="secondary">
                      Mở đúng vị trí trong bài
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

