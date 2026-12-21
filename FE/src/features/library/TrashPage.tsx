import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock, RotateCcw, Trash2 } from 'lucide-react'
import { learningService } from '@/api/service'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'

export function TrashPage() {
  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const trashQuery = useQuery({
    queryKey: ['trash'],
    queryFn: () => learningService.listTrash(),
  })

  const restoreMutation = useMutation({
    mutationFn: (id: string) => learningService.restoreItem(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['trash'] })
      void queryClient.invalidateQueries({ queryKey: ['courses'] })
      void queryClient.invalidateQueries({ queryKey: ['library'] })
      pushToast({ tone: 'success', title: 'Đã khôi phục mục từ Thùng rác' })
    },
    onError: (err) => {
      pushToast({
        tone: 'danger',
        title: 'Không thể khôi phục',
        description: err instanceof Error ? err.message : 'Mục có thể đã quá hạn 15 ngày.',
      })
    },
  })

  if (trashQuery.isLoading) return <PageSkeleton cards={2} />
  if (trashQuery.isError) {
    return (
      <ErrorState
        message={trashQuery.error instanceof Error ? trashQuery.error.message : 'Không thể tải thùng rác.'}
        onRetry={() => void trashQuery.refetch()}
      />
    )
  }

  const items = trashQuery.data ?? []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Thùng rác ({items.length})
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Nội dung bạn xóa được giữ trong 15 ngày để khôi phục (vẫn tính vào dung lượng R2). Sau 15 ngày hệ thống tự động xóa vĩnh viễn (R35).
        </p>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Trash2 className="h-6 w-6 text-[var(--text-muted)]" />}
          title="Thùng rác đang trống"
          description="Khi bạn xóa khóa học hoặc tài liệu, mục đó sẽ nằm tại đây trong vòng 15 ngày."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="divide-y divide-[var(--border-default)]">
            {items.map((item) => {
              const daysLeft = Math.max(
                0,
                Math.ceil((new Date(item.restoreUntil).getTime() - Date.now()) / 86_400_000),
              )
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="neutral">{item.kind}</Badge>
                      <p className="font-bold text-[var(--text-primary)] truncate">{item.name}</p>
                    </div>
                    <p className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)] font-mono-num">
                      <span>Xóa lúc: {new Date(item.deletedAt).toLocaleDateString('vi-VN')}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-[var(--status-warning)] font-semibold">
                        <Clock className="h-3.5 w-3.5" />
                        Còn {daysLeft} ngày để khôi phục (hạn {new Date(item.restoreUntil).toLocaleDateString('vi-VN')})
                      </span>
                    </p>
                  </div>

                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={restoreMutation.isPending}
                    onClick={() => restoreMutation.mutate(item.id)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Khôi phục
                  </Button>
                </div>
              )
            })}
          </div>
        </Card>
      )}
    </div>
  )
}

