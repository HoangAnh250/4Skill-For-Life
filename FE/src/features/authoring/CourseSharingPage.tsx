import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Copy,
  Globe,
  Lock,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import { learningService } from '@/api/service'
import type { Permission, Visibility } from '@/api/types'
import { formatPermissionLabel, hasPermission, isCourseOwner } from '@/lib/permissions'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { ErrorState, PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

const ALL_PERMISSIONS: Permission[] = [
  'viewer',
  'editor',
  'contributor',
  'download',
  'duplicate',
]

export function CourseSharingPage() {
  const { courseId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const [recipient, setRecipient] = useState('')
  const [selectedPerms, setSelectedPerms] = useState<Permission[]>(['viewer'])

  const profileQuery = useQuery({
    queryKey: ['profile'],
    queryFn: () => learningService.getProfile(),
  })

  const outlineQuery = useQuery({
    queryKey: ['outline', courseId],
    queryFn: () => learningService.getOutline(courseId),
    enabled: Boolean(courseId),
  })

  const grantsQuery = useQuery({
    queryKey: ['grants', courseId],
    queryFn: () => learningService.listGrants(courseId),
    enabled: Boolean(courseId),
  })

  const visibilityMutation = useMutation({
    mutationFn: (visibility: Visibility) =>
      learningService.setVisibility(courseId, { visibility }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['outline', courseId] })
      void queryClient.invalidateQueries({ queryKey: ['courses'] })
      pushToast({ tone: 'success', title: `Đã chuyển phạm vi khóa sang ${updated.visibility.toUpperCase()}` })
    },
  })

  const grantMutation = useMutation({
    mutationFn: () =>
      learningService.setGrant(courseId, { recipient, permissions: selectedPerms }),
    onSuccess: (grant) => {
      setRecipient('')
      setSelectedPerms(['viewer'])
      void queryClient.invalidateQueries({ queryKey: ['grants', courseId] })
      pushToast({ tone: 'success', title: `Đã cấp quyền cho @${grant.user.username}` })
    },
    onError: (err) => {
      pushToast({
        tone: 'danger',
        title: 'Không thể cấp quyền',
        description: err instanceof Error ? err.message : 'Vui lòng kiểm tra username/email.',
      })
    },
  })

  const revokeMutation = useMutation({
    mutationFn: (userId: string) => learningService.revokeGrant(courseId, userId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['grants', courseId] })
      pushToast({
        tone: 'warning',
        title: 'Đã thu hồi quyền truy cập',
        description: 'Người nhận mất quyền mở khóa gốc nhưng vẫn giữ toàn bộ lịch sử & ghi chú cá nhân (R33).',
      })
    },
  })

  const duplicateMutation = useMutation({
    mutationFn: () => learningService.duplicateCourse(courseId),
    onSuccess: (copy) => {
      void queryClient.invalidateQueries({ queryKey: ['courses'] })
      pushToast({
        tone: 'success',
        title: 'Đã sao chép khóa độc lập (Private)',
        description: copy.title,
      })
      navigate(`/courses/${copy.id}`)
    },
    onError: (err) => {
      pushToast({
        tone: 'danger',
        title: 'Không thể sao chép khóa',
        description: err instanceof Error ? err.message : 'Kiểm tra hạn mức dung lượng R2.',
      })
    },
  })

  if (outlineQuery.isLoading) return <PageSkeleton cards={2} />
  if (outlineQuery.isError) {
    return (
      <ErrorState
        message={outlineQuery.error instanceof Error ? outlineQuery.error.message : 'Không thể tải thông tin chia sẻ.'}
        onRetry={() => void outlineQuery.refetch()}
      />
    )
  }

  const course = outlineQuery.data!.course
  const owner = isCourseOwner(course, profileQuery.data)
  const canDuplicate = owner || hasPermission(course, 'duplicate')
  const grants = grantsQuery.data ?? []

  const togglePerm = (p: Permission) => {
    if (p === 'viewer') return
    setSelectedPerms((prev) =>
      prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p],
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/courses/${courseId}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay về {course.title}
        </Link>

        {canDuplicate && (
          <Button
            variant="secondary"
            size="sm"
            disabled={duplicateMutation.isPending}
            onClick={() => duplicateMutation.mutate()}
          >
            <Copy className="h-3.5 w-3.5" />
            Sao chép bản độc lập về kho của tôi (Duplicate)
          </Button>
        )}
      </div>

      <div>
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">
          Chia sẻ & Phân quyền · {course.title}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Phạm vi khóa (`Private / Shared / Public`) độc lập với trạng thái `Published / Unpublished` của từng bài học (R24–R25). Không cấp quyền Reshare.
        </p>
      </div>

      {/* Visibility Scope (Owner only) */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[var(--text-primary)]">Phạm vi hiển thị khóa học</h2>
          {!owner && <Badge tone="info">Chỉ chủ khóa được thay đổi</Badge>}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(
            [
              { id: 'private', label: 'Private (Riêng tư)', desc: 'Chỉ mình chủ khóa xem và học', Icon: Lock },
              { id: 'shared', label: 'Shared (Chọn người)', desc: 'Chỉ người được cấp quyền theo username/email', Icon: Users },
              { id: 'public', label: 'Public (Toàn thành viên)', desc: 'Mọi thành viên website đều xem bài Published', Icon: Globe },
            ] as const
          ).map((opt) => {
            const Icon = opt.Icon
            const active = course.visibility === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                disabled={!owner || visibilityMutation.isPending}
                onClick={() => visibilityMutation.mutate(opt.id)}
                className={cn(
                  'rounded-2xl border p-4 text-left transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed',
                  active
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] ring-1 ring-[var(--brand-primary)]'
                    : 'border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-[var(--brand-primary-tint)]',
                )}
              >
                <Icon className={cn('h-5 w-5', active ? 'text-[var(--brand-primary)]' : 'text-[var(--text-muted)]')} />
                <p className="mt-2.5 text-sm font-bold text-[var(--text-primary)]">{opt.label}</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{opt.desc}</p>
              </button>
            )
          })}
        </div>
      </Card>

      {/* Grant Management */}
      <Card className="p-6 space-y-5">
        <h2 className="text-base font-bold text-[var(--text-primary)]">
          Danh sách người được chia sẻ ({grants.length})
        </h2>

        {owner && (
          <form
            className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (!recipient.trim()) return
              grantMutation.mutate()
            }}
          >
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="Nhập username hoặc email bạn bè (VD: banhoc_nam hoặc nam@gmail.com)"
                required
                className="h-10 flex-1 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 text-sm"
              />
              <Button type="submit" disabled={grantMutation.isPending}>
                <UserPlus className="h-4 w-4" />
                Cấp / Cập nhật quyền
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">Quyền cấp (R25):</span>
              {ALL_PERMISSIONS.map((perm) => {
                const checked = selectedPerms.includes(perm)
                return (
                  <label
                    key={perm}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 cursor-pointer',
                      checked
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] font-semibold'
                        : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={perm === 'viewer'}
                      onChange={() => togglePerm(perm)}
                      className="accent-[var(--brand-primary)]"
                    />
                    {formatPermissionLabel(perm)}
                  </label>
                )
              })}
            </div>
          </form>
        )}

        <div className="divide-y divide-[var(--border-default)]">
          {grants.length === 0 ? (
            <p className="py-4 text-center text-sm text-[var(--text-muted)]">
              Chưa chia sẻ khóa học này với thành viên nào.
            </p>
          ) : (
            grants.map((g) => (
              <div key={g.user.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    {g.user.fullName}{' '}
                    <span className="font-normal text-xs text-[var(--text-muted)]">
                      @{g.user.username}
                    </span>
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {g.permissions.map((p) => (
                      <Badge key={p} tone={p === 'editor' ? 'brand' : 'neutral'}>
                        {formatPermissionLabel(p)}
                      </Badge>
                    ))}
                  </div>
                </div>

                {owner && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-[var(--status-danger)]"
                    onClick={() => revokeMutation.mutate(g.user.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Thu hồi quyền
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  )
}

