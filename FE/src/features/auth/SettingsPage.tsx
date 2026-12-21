import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, LogOut, Save, Shield, User } from 'lucide-react'
import { learningService } from '@/api/service'
import type { ProfileInput, Score, Skill } from '@/api/types'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { ErrorState, PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

const ALL_SKILLS: Array<{ id: Skill; label: string }> = [
  { id: 'listening', label: 'Listening' },
  { id: 'reading', label: 'Reading' },
  { id: 'speaking', label: 'Speaking' },
  { id: 'writing', label: 'Writing' },
]

const WEEKDAYS = [
  { d: 1, label: 'T2' },
  { d: 2, label: 'T3' },
  { d: 3, label: 'T4' },
  { d: 4, label: 'T5' },
  { d: 5, label: 'T6' },
  { d: 6, label: 'T7' },
  { d: 7, label: 'CN' },
]

export function SettingsPage() {
  const [tab, setTab] = useState<'profile' | 'security'>('profile')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const profileQuery = useQuery({
    queryKey: ['profile'],
    queryFn: () => learningService.getProfile(),
  })

  // Profile form state (strictly per R22: no gender, bio, or examDate)
  const [fullName, setFullName] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [level, setLevel] = useState('')
  const [dailyMinutes, setDailyMinutes] = useState<number>(60)
  const [dailyWords, setDailyWords] = useState<number>(20)
  const [weak, setWeak] = useState<Skill[]>([])
  const [priority, setPriority] = useState<Skill[]>([])
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5])
  const [scores, setScores] = useState<Score[]>([])

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')

  useEffect(() => {
    const p = profileQuery.data
    if (!p) return
    setFullName(p.fullName)
    setBirthDate(p.birthDate ?? '')
    setLevel(p.level ?? '')
    setDailyMinutes(p.dailyMinutes ?? 60)
    setDailyWords(p.dailyWords ?? 20)
    setWeak(p.weak ?? [])
    setPriority(p.priority ?? [])
    setWeekdays(p.weekdays ?? [1, 2, 3, 4, 5])
    setScores(
      ALL_SKILLS.map((s) => {
        const found = p.scores?.find((x) => x.skill === s.id)
        return found ?? { skill: s.id, current: null, target: null }
      }),
    )
  }, [profileQuery.data])

  const updateMutation = useMutation({
    mutationFn: (onboarding: ProfileInput['onboarding']) =>
      learningService.updateProfile({
        fullName: fullName.trim(),
        birthDate: birthDate || null,
        level: level.trim() || null,
        dailyMinutes,
        dailyWords,
        weak,
        priority,
        weekdays,
        scores,
        timeZone: profileQuery.data?.timeZone || 'Asia/Ho_Chi_Minh',
        onboarding,
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['profile'], saved)
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      pushToast({ tone: 'success', title: 'Đã lưu hồ sơ & mục tiêu học tập' })
    },
    onError: (err) => {
      pushToast({
        tone: 'danger',
        title: 'Không thể lưu hồ sơ',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    },
  })

  const passwordMutation = useMutation({
    mutationFn: () => learningService.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      setCurrentPassword('')
      setNewPassword('')
      pushToast({
        tone: 'success',
        title: 'Đã đổi mật khẩu',
        description: 'Theo quy ước bảo mật, các phiên khác sẽ bị thu hồi.',
      })
    },
    onError: (err) => {
      pushToast({
        tone: 'danger',
        title: 'Không thể đổi mật khẩu',
        description: err instanceof Error ? err.message : 'Vui lòng kiểm tra lại.',
      })
    },
  })

  const logoutMutation = useMutation({
    mutationFn: () => learningService.logout(),
    onSuccess: () => {
      pushToast({ tone: 'info', title: 'Đã đăng xuất khỏi phiên hiện tại' })
      navigate('/login')
    },
  })

  if (profileQuery.isLoading) return <PageSkeleton cards={2} />
  if (profileQuery.isError) {
    return (
      <ErrorState
        message={profileQuery.error instanceof Error ? profileQuery.error.message : 'Không thể tải hồ sơ.'}
        onRetry={() => void profileQuery.refetch()}
      />
    )
  }

  const profile = profileQuery.data!

  const toggleSkill = (list: Skill[], setList: (v: Skill[]) => void, id: Skill) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
  }

  const updateScore = (skill: Skill, field: 'current' | 'target', raw: string) => {
    const val = raw.trim() === '' ? null : Math.max(0, Number(raw))
    setScores((prev) => prev.map((s) => (s.skill === skill ? { ...s, [field]: val } : s)))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Hồ sơ học tập & Cài đặt
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Cập nhật thông tin cá nhân hóa TOEIC 4 kỹ năng (phân biệt rõ chưa nhập với giá trị 0).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/login">
            <Button variant="outline" size="sm">
              Xem trang Đăng nhập
            </Button>
          </Link>
          <Button variant="ghost" size="sm" onClick={() => logoutMutation.mutate()}>
            <LogOut className="h-3.5 w-3.5" />
            Đăng xuất
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] p-1">
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer',
            tab === 'profile' ? 'bg-[var(--brand-primary)] text-white' : 'text-[var(--text-secondary)]',
          )}
        >
          <User className="h-3.5 w-3.5" />
          Hồ sơ & Mục tiêu (R22)
        </button>
        <button
          type="button"
          onClick={() => setTab('security')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer',
            tab === 'security' ? 'bg-[var(--brand-primary)] text-white' : 'text-[var(--text-secondary)]',
          )}
        >
          <Shield className="h-3.5 w-3.5" />
          Mật khẩu & Bảo mật
        </button>
      </div>

      {tab === 'profile' ? (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault()
            updateMutation.mutate('done')
          }}
        >
          <Card className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--text-primary)]">Thông tin tài khoản</h2>
              <div className="flex items-center gap-2">
                <Badge tone="neutral">@{profile.username}</Badge>
                <Badge tone="brand">{profile.role.toUpperCase()}</Badge>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                Họ và tên
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                Ngày sinh (tùy chọn)
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                Trình độ / Mục tiêu chung
                <input
                  type="text"
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  placeholder="VD: Cơ bản → 750+ TOEIC"
                  className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Điểm TOEIC hiện tại & mục tiêu theo 4 kỹ năng
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Để trống nghĩa là chưa nhập (null), khác với nhập số 0.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {scores.map((sc) => (
                <div
                  key={sc.skill}
                  className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 space-y-2.5"
                >
                  <p className="text-sm font-bold capitalize text-[var(--text-primary)]">{sc.skill}</p>
                  <label className="block text-xs text-[var(--text-secondary)]">
                    Hiện tại
                    <input
                      type="number"
                      min={0}
                      max={495}
                      value={sc.current ?? ''}
                      onChange={(e) => updateScore(sc.skill, 'current', e.target.value)}
                      placeholder="Chưa nhập"
                      className="mt-1 h-9 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 font-mono-num text-sm"
                    />
                  </label>
                  <label className="block text-xs text-[var(--text-secondary)]">
                    Mục tiêu
                    <input
                      type="number"
                      min={0}
                      max={495}
                      value={sc.target ?? ''}
                      onChange={(e) => updateScore(sc.skill, 'target', e.target.value)}
                      placeholder="Chưa nhập"
                      className="mt-1 h-9 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 font-mono-num text-sm"
                    />
                  </label>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Nhịp học hằng ngày & Kỹ năng ưu tiên
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                Thời lượng học mỗi ngày (phút)
                <input
                  type="number"
                  min={5}
                  max={480}
                  value={dailyMinutes}
                  onChange={(e) => setDailyMinutes(Number(e.target.value))}
                  className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 font-mono-num text-sm"
                />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
                Số từ vựng mỗi ngày
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={dailyWords}
                  onChange={(e) => setDailyWords(Number(e.target.value))}
                  className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 font-mono-num text-sm"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">Kỹ năng yếu</span>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_SKILLS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleSkill(weak, setWeak, s.id)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-xs font-medium cursor-pointer',
                        weak.includes(s.id)
                          ? 'border-[var(--status-warning)] bg-[var(--status-warning-bg)] text-[var(--status-warning)]'
                          : 'border-[var(--border-default)] text-[var(--text-secondary)]',
                      )}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">Kỹ năng ưu tiên</span>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_SKILLS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleSkill(priority, setPriority, s.id)}
                      className={cn(
                        'rounded-full border px-3 py-1 text-xs font-medium cursor-pointer',
                        priority.includes(s.id)
                          ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                          : 'border-[var(--border-default)] text-[var(--text-secondary)]',
                      )}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">Lịch học trong tuần</span>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((w) => (
                  <button
                    key={w.d}
                    type="button"
                    onClick={() =>
                      setWeekdays((prev) =>
                        prev.includes(w.d) ? prev.filter((x) => x !== w.d) : [...prev, w.d].sort(),
                      )
                    }
                    className={cn(
                      'h-9 w-11 rounded-xl border text-xs font-bold cursor-pointer',
                      weekdays.includes(w.d)
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                        : 'border-[var(--border-default)] text-[var(--text-secondary)]',
                    )}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => updateMutation.mutate('skipped')}
                disabled={updateMutation.isPending}
              >
                Bỏ qua onboarding
              </Button>
              <Button type="submit" disabled={updateMutation.isPending}>
                <Save className="h-4 w-4" />
                {updateMutation.isPending ? 'Đang lưu...' : 'Lưu thay đổi'}
              </Button>
            </div>
          </Card>
        </form>
      ) : (
        <Card className="max-w-lg p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[var(--brand-primary)]" />
            <h2 className="text-base font-bold text-[var(--text-primary)]">Đổi mật khẩu</h2>
          </div>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              passwordMutation.mutate()
            }}
          >
            <label className="block space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
              Mật khẩu hiện tại
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
              Mật khẩu mới (tối thiểu 6 ký tự)
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={6}
                required
                className="mt-1 h-10 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-sm"
              />
            </label>
            <Button type="submit" disabled={passwordMutation.isPending}>
              {passwordMutation.isPending ? 'Đang cập nhật...' : 'Đổi mật khẩu'}
            </Button>
          </form>
        </Card>
      )}
    </div>
  )
}

