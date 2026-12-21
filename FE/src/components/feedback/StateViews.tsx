import type { ReactNode } from 'react'
import { AlertTriangle, FolderOpen, Lock, RefreshCw, X } from 'lucide-react'
import { Button, Card, Skeleton } from '@/components/ui/Primitives'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <Card className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--bg-muted)] text-[var(--text-muted)]">
        {icon ?? <FolderOpen className="h-6 w-6" />}
      </div>
      <h3 className="text-base font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">{description}</p>
      {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </Card>
  )
}

export function ErrorState({
  title = 'Đã xảy ra lỗi khi tải dữ liệu',
  message,
  onRetry,
}: {
  title?: string
  message: string
  onRetry?: () => void
}) {
  return (
    <Card className="flex flex-col items-center justify-center border-[var(--status-danger-bg)] px-6 py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--status-danger-bg)] text-[var(--status-danger)]">
        <AlertTriangle className="h-6 w-6" />
      </div>
      <h3 className="text-base font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">{message}</p>
      {onRetry && (
        <Button variant="outline" className="mt-5" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" />
          Thử lại
        </Button>
      )}
    </Card>
  )
}

export function ForbiddenState({
  title = 'Không có quyền truy cập',
  description = 'Quyền truy cập nội dung này không còn hiệu lực hoặc đã bị chủ khóa thu hồi. Lịch sử học và ghi chú cá nhân của bạn vẫn được bảo toàn.',
  action,
}: {
  title?: string
  description?: string
  action?: ReactNode
}) {
  return (
    <Card className="flex flex-col items-center justify-center border-[var(--status-warning-bg)] px-6 py-12 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--status-danger-bg)] text-[var(--status-danger)]">
        <Lock className="h-6 w-6" />
      </div>
      <h3 className="text-base font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-1.5 max-w-lg text-sm text-[var(--text-secondary)]">{description}</p>
      {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </Card>
  )
}

export function PageSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Đang tải nội dung">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: cards }).map((_, i) => (
          <Card key={i} className="p-5 space-y-3">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-2 w-full" />
          </Card>
        ))}
      </div>
    </div>
  )
}

export function ToastViewport() {
  const { toasts, dismissToast } = useUiStore()
  if (toasts.length === 0) return null

  const toneBorder = {
    info: 'border-[var(--status-info)]',
    success: 'border-[var(--status-success)]',
    warning: 'border-[var(--status-warning)]',
    danger: 'border-[var(--status-danger)]',
  }

  return (
    <div
      aria-live="polite"
      className="fixed right-4 z-50 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-5 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            'flex items-start justify-between gap-3 rounded-xl border-l-4 border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 shadow-lg',
            toneBorder[t.tone],
          )}
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--text-primary)]">{t.title}</p>
            {t.description && (
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{t.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="Đóng thông báo"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  )
}

