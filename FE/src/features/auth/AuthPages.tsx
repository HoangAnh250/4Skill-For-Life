import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, CheckCircle2, GraduationCap, KeyRound, Mail, Ticket } from 'lucide-react'
import { learningService } from '@/api/service'
import { isApiError } from '@/api/types'
import { Badge, Button, Card } from '@/components/ui/Primitives'
import { ToastViewport } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'

function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md p-7 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-md"
            style={{ background: 'linear-gradient(135deg, #6be0f4 0%, #6355e8 60%, #e583c0 100%)' }}
          >
            <GraduationCap className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">{title}</h1>
          <p className="text-sm text-[var(--text-secondary)]">{subtitle}</p>
        </div>
        {children}
      </Card>
      <ToastViewport />
    </div>
  )
}

export function LoginPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const [identifier, setIdentifier] = useState('learner')
  const [password, setPassword] = useState('demo1234')
  const [remember, setRemember] = useState(true)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const loginMutation = useMutation({
    mutationFn: () => learningService.login({ identifier, password, remember }),
    onSuccess: (profile) => {
      queryClient.setQueryData(['profile'], profile)
      pushToast({ tone: 'success', title: `Chào mừng trở lại, ${profile.fullName}` })
      const returnUrl = searchParams.get('returnUrl') || '/'
      navigate(returnUrl, { replace: true })
    },
    onError: (err) => {
      if (isApiError(err)) {
        const next: Record<string, string> = {}
        err.errors.forEach((e) => {
          next[e.field] = e.message
        })
        setFieldErrors(next)
      }
      pushToast({
        tone: 'danger',
        title: 'Đăng nhập chưa thành công',
        description: err instanceof Error ? err.message : 'Kiểm tra lại thông tin đăng nhập.',
      })
    },
  })

  return (
    <AuthShell
      title="Đăng nhập 4Skill For Life"
      subtitle="Học tiếng Anh 4 kỹ năng cá nhân hóa cho bạn và nhóm bạn bè."
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          setFieldErrors({})
          loginMutation.mutate()
        }}
      >
        <label className="block space-y-1.5 text-xs font-semibold text-[var(--text-secondary)]">
          Email hoặc tên đăng nhập
          <input
            type="text"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="minh@example.org hoặc learner"
            required
            className="mt-1 h-11 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 text-sm text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
          />
          {fieldErrors.identifier && (
            <span className="text-xs text-[var(--status-danger)]">{fieldErrors.identifier}</span>
          )}
        </label>

        <label className="block space-y-1.5 text-xs font-semibold text-[var(--text-secondary)]">
          Mật khẩu
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
            className="mt-1 h-11 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 text-sm text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
          />
          {fieldErrors.password && (
            <span className="text-xs text-[var(--status-danger)]">{fieldErrors.password}</span>
          )}
        </label>

        <div className="flex items-center justify-between text-xs">
          <label className="inline-flex items-center gap-2 text-[var(--text-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 accent-[var(--brand-primary)]"
            />
            Ghi nhớ đăng nhập (tối đa 30 ngày)
          </label>
          <Link to="/reset" className="font-semibold text-[var(--brand-primary)] hover:underline">
            Quên mật khẩu?
          </Link>
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full justify-center"
          disabled={loginMutation.isPending}
        >
          {loginMutation.isPending ? 'Đang đăng nhập...' : 'Đăng nhập'}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </form>

      <div className="border-t border-[var(--border-default)] pt-4 text-center text-xs text-[var(--text-secondary)]">
        Chưa có tài khoản?{' '}
        <Link to="/register" className="font-semibold text-[var(--brand-primary)] hover:underline">
          Đăng ký bằng mã mời
        </Link>
      </div>
    </AuthShell>
  )
}

export function RegisterPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const [inviteCode, setInviteCode] = useState(searchParams.get('code') ?? '4SKILL-2026-FRIENDS')
  const [fullName, setFullName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [registered, setRegistered] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const registerMutation = useMutation({
    mutationFn: () =>
      learningService.register({ inviteCode, fullName, username, email, password }),
    onSuccess: (profile) => {
      queryClient.setQueryData(['profile'], profile)
      setRegistered(true)
      pushToast({ tone: 'success', title: 'Tạo tài khoản thành công!' })
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đăng ký.')
    },
  })

  if (registered) {
    return (
      <AuthShell
        title="Chào mừng gia nhập 4Skill For Life!"
        subtitle="Bạn có thể thiết lập mục tiêu TOEIC ngay bây giờ hoặc bỏ qua để vào Dashboard (R23)."
      >
        <div className="flex flex-col gap-2.5">
          <Button size="lg" className="w-full justify-center" onClick={() => navigate('/settings')}>
            Thiết lập mục tiêu học tập
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="w-full justify-center"
            onClick={() => navigate('/')}
          >
            Bỏ qua & vào thẳng Tổng quan
          </Button>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Đăng ký bằng mã mời"
      subtitle="Nền tảng chỉ mở đăng ký qua mã mời hoặc liên kết mời do Admin cấp (R19)."
    >
      <form
        className="space-y-3.5"
        onSubmit={(e) => {
          e.preventDefault()
          setErrorMsg(null)
          registerMutation.mutate()
        }}
      >
        <label className="block space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1">
            <Ticket className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
            Mã mời (Invite Code)
          </span>
          <input
            type="text"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            required
            className="mt-1 h-10.5 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 font-mono-num text-sm text-[var(--text-primary)]"
          />
        </label>

        <label className="block space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
          Họ và tên
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nguyễn Minh Anh"
            required
            className="mt-1 h-10.5 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 text-sm text-[var(--text-primary)]"
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
            Tên đăng nhập
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="minhanh"
              required
              className="mt-1 h-10.5 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)]"
            />
          </label>
          <label className="block space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
            Email (Gmail)
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@gmail.com"
              required
              className="mt-1 h-10.5 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)]"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
          Mật khẩu
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Tối thiểu 6 ký tự"
            minLength={6}
            required
            className="mt-1 h-10.5 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 text-sm text-[var(--text-primary)]"
          />
        </label>

        {errorMsg && (
          <p className="rounded-xl bg-[var(--status-danger-bg)] px-3.5 py-2 text-xs text-[var(--status-danger)]">
            {errorMsg}
          </p>
        )}

        <Button
          type="submit"
          size="lg"
          className="w-full justify-center"
          disabled={registerMutation.isPending}
        >
          {registerMutation.isPending ? 'Đang tạo tài khoản...' : 'Hoàn tất đăng ký'}
        </Button>
      </form>

      <div className="border-t border-[var(--border-default)] pt-4 text-center text-xs text-[var(--text-secondary)]">
        Đã có tài khoản?{' '}
        <Link to="/login" className="font-semibold text-[var(--brand-primary)] hover:underline">
          Đăng nhập
        </Link>
      </div>
    </AuthShell>
  )
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const [mode, setMode] = useState<'forgot' | 'reset'>(
    searchParams.get('token') ? 'reset' : 'forgot',
  )
  const [email, setEmail] = useState('')
  const [token, setToken] = useState(searchParams.get('token') ?? '')
  const [password, setPassword] = useState('')
  const [doneMsg, setDoneMsg] = useState<string | null>(null)
  const pushToast = useUiStore((s) => s.pushToast)

  const forgotMutation = useMutation({
    mutationFn: () => learningService.forgotPassword({ email }),
    onSuccess: () => {
      setDoneMsg(
        'Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu một lần đã được gửi tới hộp thư của bạn.',
      )
    },
  })

  const resetMutation = useMutation({
    mutationFn: () => learningService.resetPassword({ token, password }),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Đặt lại mật khẩu thành công' })
      setDoneMsg('Mật khẩu đã được cập nhật và toàn bộ phiên cũ đã thu hồi. Hãy đăng nhập lại.')
    },
  })

  return (
    <AuthShell
      title="Quên & Đặt lại mật khẩu"
      subtitle="Gửi liên kết đặt lại mật khẩu đến Gmail đã đăng ký (không gửi mật khẩu dạng văn bản)."
    >
      <div className="flex justify-center gap-2">
        <Badge
          tone={mode === 'forgot' ? 'brand' : 'neutral'}
          className="cursor-pointer px-3 py-1"
          onClick={() => {
            setMode('forgot')
            setDoneMsg(null)
          }}
        >
          <Mail className="h-3.5 w-3.5" /> Gửi email
        </Badge>
        <Badge
          tone={mode === 'reset' ? 'brand' : 'neutral'}
          className="cursor-pointer px-3 py-1"
          onClick={() => {
            setMode('reset')
            setDoneMsg(null)
          }}
        >
          <KeyRound className="h-3.5 w-3.5" /> Nhập token mới
        </Badge>
      </div>

      {doneMsg ? (
        <div className="rounded-2xl bg-[var(--status-success-bg)] p-4 text-center space-y-3">
          <CheckCircle2 className="mx-auto h-7 w-7 text-[var(--status-success)]" />
          <p className="text-sm text-[var(--text-primary)]">{doneMsg}</p>
          <Link to="/login" className="inline-block">
            <Button size="sm">Quay lại Đăng nhập</Button>
          </Link>
        </div>
      ) : mode === 'forgot' ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            forgotMutation.mutate()
          }}
        >
          <label className="block space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
            Email đã đăng ký
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="minh@gmail.com"
              required
              className="mt-1 h-11 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 text-sm text-[var(--text-primary)]"
            />
          </label>
          <Button type="submit" size="lg" className="w-full justify-center" disabled={forgotMutation.isPending}>
            {forgotMutation.isPending ? 'Đang gửi...' : 'Gửi liên kết đặt lại mật khẩu'}
          </Button>
        </form>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            resetMutation.mutate()
          }}
        >
          <label className="block space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
            Token đặt lại mật khẩu
            <input
              type="text"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Dán mã token từ email"
              required
              className="mt-1 h-11 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 font-mono-num text-sm text-[var(--text-primary)]"
            />
          </label>
          <label className="block space-y-1 text-xs font-semibold text-[var(--text-secondary)]">
            Mật khẩu mới
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
              className="mt-1 h-11 w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 text-sm text-[var(--text-primary)]"
            />
          </label>
          <Button type="submit" size="lg" className="w-full justify-center" disabled={resetMutation.isPending}>
            Cập nhật mật khẩu mới
          </Button>
        </form>
      )}

      <div className="border-t border-[var(--border-default)] pt-4 text-center text-xs">
        <Link to="/login" className="font-semibold text-[var(--brand-primary)] hover:underline">
          ← Quay lại Đăng nhập
        </Link>
      </div>
    </AuthShell>
  )
}

