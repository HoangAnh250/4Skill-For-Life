import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Ban,
  Copy,
  FileWarning,
  Plus,
  Search,
  ShieldAlert,
  Ticket,
  Users,
} from 'lucide-react'
import { learningService } from '@/api/service'
import type { IncidentInput } from '@/api/types'
import { formatBytes, formatDuration } from '@/lib/format'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { ForbiddenState, PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

export function AdminPage() {
  const [tab, setTab] = useState<'invites' | 'users' | 'incidents'>('invites')
  const [maxUses, setMaxUses] = useState(5)
  const [expiresDays, setExpiresDays] = useState<string>('30')
  const [userSearch, setUserSearch] = useState('')
  const [selectedUserId, setSelectedUserId] = useState<string>('')

  // Incident inspection form (R28, R34)
  const [ticket, setTicket] = useState('')
  const [reason, setReason] = useState('')
  const [kind, setKind] = useState<IncidentInput['kind']>('note')
  const [resourceId, setResourceId] = useState('00000000-0000-4000-8000-000000000901')
  const [inspectionResult, setInspectionResult] = useState<string | null>(null)

  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const profileQuery = useQuery({
    queryKey: ['profile'],
    queryFn: () => learningService.getProfile(),
  })

  const isAdmin = profileQuery.data?.role === 'admin'

  const invitesQuery = useQuery({
    queryKey: ['admin-invites'],
    queryFn: () => learningService.listInvites(),
    enabled: isAdmin,
  })

  const usersQuery = useQuery({
    queryKey: ['admin-users', userSearch],
    queryFn: () => learningService.listUsers(userSearch || undefined),
    enabled: isAdmin,
  })

  const statsQuery = useQuery({
    queryKey: ['admin-user-stats', selectedUserId],
    queryFn: () => learningService.getUserStats(selectedUserId),
    enabled: isAdmin && Boolean(selectedUserId),
  })

  const incidentsQuery = useQuery({
    queryKey: ['admin-incidents'],
    queryFn: () => learningService.listIncidents(),
    enabled: isAdmin,
  })

  const createInviteMutation = useMutation({
    mutationFn: () =>
      learningService.createInvite({
        maxUses,
        expiresAt:
          expiresDays === ''
            ? null
            : new Date(Date.now() + Number(expiresDays) * 86_400_000).toISOString(),
      }),
    onSuccess: (inv) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-invites'] })
      pushToast({ tone: 'success', title: `Đã tạo mã mời ${inv.code}` })
    },
  })

  const disableInviteMutation = useMutation({
    mutationFn: (id: string) => learningService.disableInvite(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-invites'] })
      pushToast({ tone: 'warning', title: 'Đã vô hiệu hóa mã mời' })
    },
  })

  const inspectMutation = useMutation({
    mutationFn: () =>
      learningService.inspectResource(
        selectedUserId || usersQuery.data?.[0]?.id || '',
        { ticket, reason, kind, resourceId },
      ),
    onSuccess: (res) => {
      setInspectionResult(res.body ?? 'Đã mở phiên kiểm tra sự cố có nhật ký.')
      setTicket('')
      setReason('')
      void queryClient.invalidateQueries({ queryKey: ['admin-incidents'] })
      pushToast({ tone: 'warning', title: `Đã ghi nhật ký kiểm tra sự cố ${res.incident.ticket}` })
    },
    onError: (err) => {
      pushToast({
        tone: 'danger',
        title: 'Chưa đủ thông tin kiểm tra sự cố',
        description: err instanceof Error ? err.message : 'Bắt buộc nhập ticket và lý do.',
      })
    },
  })

  if (profileQuery.isLoading) return <PageSkeleton cards={2} />

  if (!isAdmin) {
    return (
      <ForbiddenState
        title="Trang này chỉ dành cho Quản trị viên (Admin)"
        description="Vai trò hiện tại của bạn là User. Để trải nghiệm giao diện quản trị trong môi trường Mock, hãy bấm nút Mock Dev trên góc phải và chọn vai trò Admin."
      />
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Quản trị hệ thống (Admin Console)
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Quản lý mã mời (R30), thống kê tài khoản & dung lượng, và cơ chế mở nội dung riêng tư có ticket & nhật ký bảo mật (R28, R34).
        </p>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] p-1">
        {(
          [
            { id: 'invites', label: 'Mã mời đăng ký', Icon: Ticket },
            { id: 'users', label: 'Thành viên & Thống kê', Icon: Users },
            { id: 'incidents', label: 'Kiểm tra sự cố & Nhật ký (R34)', Icon: ShieldAlert },
          ] as const
        ).map((t) => {
          const Icon = t.Icon
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer',
                tab === t.id ? 'bg-[var(--brand-primary)] text-white' : 'text-[var(--text-secondary)]',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          )
        })}
      </div>

      {/* TAB 1: INVITES */}
      {tab === 'invites' && (
        <div className="space-y-4">
          <Card className="p-5">
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(e) => {
                e.preventDefault()
                createInviteMutation.mutate()
              }}
            >
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Số lượt dùng tối đa
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={maxUses}
                  onChange={(e) => setMaxUses(Number(e.target.value))}
                  className="mt-1 block h-10 w-36 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 font-mono-num text-sm"
                />
              </label>
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Hạn dùng (ngày, để trống = vô hạn)
                <input
                  type="number"
                  min={1}
                  value={expiresDays}
                  onChange={(e) => setExpiresDays(e.target.value)}
                  placeholder="Không giới hạn"
                  className="mt-1 block h-10 w-52 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 font-mono-num text-sm"
                />
              </label>
              <Button type="submit" disabled={createInviteMutation.isPending}>
                <Plus className="h-4 w-4" />
                Tạo mã mời mới
              </Button>
            </form>
          </Card>

          <Card className="overflow-hidden">
            <div className="divide-y divide-[var(--border-default)]">
              {(invitesQuery.data ?? []).map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-base font-bold text-[var(--brand-primary)]">
                        {inv.code}
                      </span>
                      <Badge tone={inv.disabled ? 'danger' : 'success'}>
                        {inv.disabled ? 'Đã vô hiệu hóa' : 'Đang hoạt động'}
                      </Badge>
                      <Badge tone="neutral" className="font-mono-num">
                        Đã dùng: {inv.usedBy.length}/{inv.maxUses}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                      Hạn dùng:{' '}
                      {inv.expiresAt ? new Date(inv.expiresAt).toLocaleDateString('vi-VN') : 'Không giới hạn'}
                      {inv.usedBy.length > 0 &&
                        ` · Người đã dùng: ${inv.usedBy.map((u) => u.fullName).join(', ')}`}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        void navigator.clipboard?.writeText(inv.link)
                        pushToast({ tone: 'success', title: `Đã sao chép link mời (${inv.code})` })
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Sao chép link
                    </Button>
                    {!inv.disabled && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-[var(--status-danger)]"
                        onClick={() => disableInviteMutation.mutate(inv.id)}
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Vô hiệu hóa
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: USERS & STATS */}
      {tab === 'users' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <Card className="p-5 space-y-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Tìm tài khoản theo tên, username hoặc email..."
                className="h-10 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] pl-10 pr-4 text-sm"
              />
            </div>

            <div className="space-y-2.5">
              {(usersQuery.data ?? []).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setSelectedUserId(u.id)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-colors cursor-pointer',
                    selectedUserId === u.id
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]'
                      : 'border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-[var(--brand-primary-tint)]',
                  )}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[var(--text-primary)]">
                      {u.fullName}{' '}
                      <span className="text-xs font-normal text-[var(--text-muted)]">@{u.username}</span>
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {u.email} · {u.courseCount} khóa · {u.fileCount} file
                    </p>
                  </div>
                  <div className="text-right font-mono-num text-xs shrink-0">
                    <p className="font-bold text-[var(--text-primary)]">{formatBytes(u.storage.usedBytes)}</p>
                    <p className="text-[var(--text-muted)]">/ {formatBytes(u.storage.limitBytes)}</p>
                  </div>
                </button>
              ))}
            </div>
          </Card>

          <Card className="p-5 space-y-4">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Thống kê học tập tài khoản (R34)
            </h2>
            {!selectedUserId ? (
              <p className="py-10 text-center text-sm text-[var(--text-muted)]">
                Chọn một tài khoản bên trái để xem thời gian học, tiến độ khóa và lịch sử thi.
              </p>
            ) : statsQuery.isLoading ? (
              <PageSkeleton cards={1} />
            ) : statsQuery.data ? (
              <div className="space-y-4">
                <div className="rounded-2xl bg-[var(--bg-canvas)] p-4">
                  <p className="text-xs text-[var(--text-muted)]">Tổng thời gian học</p>
                  <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--brand-primary)]">
                    {formatDuration(statsQuery.data.seconds)}
                  </p>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  Ghi chú cá nhân, Flashcard riêng, bản ghi Speaking, Writing và tài liệu Private được ẩn mặc định. Dùng tab <strong>Kiểm tra sự cố</strong> nếu cần mở theo ticket.
                </p>
              </div>
            ) : null}
          </Card>
        </div>
      )}

      {/* TAB 3: INCIDENT INSPECTION & AUDIT LOG */}
      {tab === 'incidents' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="p-6 space-y-4">
            <div className="flex items-center gap-2">
              <FileWarning className="h-5 w-5 text-[var(--status-warning)]" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Mở tài nguyên riêng tư khi xử lý sự cố
              </h2>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Mọi lượt mở nội dung riêng tư bắt buộc khai báo <strong>mã ticket</strong> và <strong>lý do</strong>, đồng thời được ghi vào nhật ký hệ thống trước khi trả dữ liệu (R28, R34).
            </p>

            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault()
                inspectMutation.mutate()
              }}
            >
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Mã ticket *
                  <input
                    type="text"
                    value={ticket}
                    onChange={(e) => setTicket(e.target.value)}
                    placeholder="VD: INC-2026-042"
                    required
                    className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 font-mono-num text-sm"
                  />
                </label>
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Loại tài nguyên
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as IncidentInput['kind'])}
                    className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-sm"
                  >
                    <option value="note">Ghi chú (note)</option>
                    <option value="deck">Flashcard cá nhân (deck)</option>
                    <option value="recording">Bản ghi Speaking</option>
                    <option value="writing">Bài Writing</option>
                    <option value="file">Tài liệu Private (file)</option>
                    <option value="course">Khóa học Private</option>
                  </select>
                </label>
              </div>

              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                UUID Tài nguyên
                <input
                  type="text"
                  value={resourceId}
                  onChange={(e) => setResourceId(e.target.value)}
                  required
                  className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 font-mono-num text-xs"
                />
              </label>

              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Lý do mở truy cập *
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Mô tả rõ sự cố người dùng báo cáo cần hỗ trợ..."
                  required
                  className="mt-1 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 text-sm"
                />
              </label>

              <Button type="submit" disabled={inspectMutation.isPending}>
                <ShieldAlert className="h-4 w-4" />
                Ghi nhật ký & Mở kiểm tra
              </Button>
            </form>

            {inspectionResult && (
              <div className="rounded-2xl border border-[var(--status-warning)] bg-[var(--status-warning-bg)] p-4 text-xs text-[var(--text-primary)]">
                {inspectionResult}
              </div>
            )}
          </Card>

          <Card className="p-6 space-y-4">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Nhật ký truy cập sự cố ({incidentsQuery.data?.length ?? 0})
            </h2>
            <div className="space-y-2.5">
              {(incidentsQuery.data ?? []).map((inc) => (
                <div
                  key={inc.id}
                  className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="warning" className="font-mono-num">
                      {inc.ticket}
                    </Badge>
                    <Badge tone="neutral">{inc.kind}</Badge>
                  </div>
                  <p className="font-medium text-[var(--text-primary)]">{inc.reason}</p>
                  <p className="font-mono-num text-[11px] text-[var(--text-muted)]">
                    Mở lúc: {new Date(inc.openedAt).toLocaleString('vi-VN')}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}

