import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/cn'

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-[#6355e8] to-[#7c6af2] text-white hover:opacity-95 border border-transparent shadow-[0_8px_20px_-6px_rgba(99,85,232,0.5)] hover:shadow-[0_12px_26px_-6px_rgba(99,85,232,0.58)] active:scale-[0.98]',
  secondary:
    'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] hover:bg-[var(--brand-primary-tint)] border border-transparent active:scale-[0.98]',
  outline:
    'bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)] border border-[var(--border-default)] shadow-xs',
  ghost:
    'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] border border-transparent',
  danger:
    'bg-[var(--status-danger)] text-white hover:opacity-90 border border-transparent',
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8.5 px-4 text-xs gap-1.5 rounded-full',
  md: 'h-9.5 px-4.5 text-sm gap-2 rounded-full',
  lg: 'h-11 px-5.5 text-sm gap-2 rounded-full',
  icon: 'h-9 w-9 p-0 rounded-full justify-center',
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center font-medium transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap',
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    />
  )
}

type BadgeTone = 'neutral' | 'brand' | 'secondary' | 'success' | 'warning' | 'danger' | 'info'

const badgeTones: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--bg-muted)] text-[var(--text-secondary)] border-transparent',
  brand: 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] border-transparent',
  secondary: 'bg-[var(--brand-secondary-soft)] text-[var(--brand-secondary)] border-transparent',
  success: 'bg-[var(--status-success-bg)] text-[var(--status-success)] border-transparent',
  warning: 'bg-[var(--status-warning-bg)] text-[var(--status-warning)] border-transparent',
  danger: 'bg-[var(--status-danger-bg)] text-[var(--status-danger)] border-transparent',
  info: 'bg-[var(--status-info-bg)] text-[var(--status-info)] border-transparent',
}

export function Badge({
  tone = 'neutral',
  className,
  children,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-medium rounded-full border whitespace-nowrap',
        badgeTones[tone],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  )
}

export function Card({
  className,
  interactive = false,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        'bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-[26px] shadow-[var(--shadow-card)] transition-all duration-200',
        interactive &&
          'hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)] hover:border-[var(--brand-primary-tint)]',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-2xl bg-[var(--bg-muted)]', className)}
    />
  )
}

export function ProgressBar({
  percent,
  label,
  tone = 'default',
  className,
}: {
  percent: number | null | undefined
  label?: ReactNode
  tone?: 'default' | 'warning' | 'danger'
  className?: string
}) {
  const safe = percent === null || percent === undefined ? 0 : Math.max(0, Math.min(100, percent))
  const isComplete = percent === 100
  const fillClass =
    tone === 'danger'
      ? 'bg-[var(--status-danger)]'
      : tone === 'warning'
        ? 'bg-[var(--status-warning)]'
        : isComplete
          ? 'bg-[var(--status-success)]'
          : 'bg-gradient-to-r from-[#56ccf2] via-[#7c6af2] to-[#c775e8]'
  return (
    <div className={cn('w-full', className)}>
      {label && <div className="mb-1.5 flex items-center justify-between text-xs">{label}</div>}
      <div
        role="progressbar"
        aria-valuenow={percent ?? 0}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]"
      >
        <div
          className={cn('h-full rounded-full transition-all duration-500 ease-out', fillClass)}
          style={{ width: `${safe}%` }}
        />
      </div>
    </div>
  )
}

export function ProgressRing({
  percent,
  size = 64,
  strokeWidth = 6,
  label,
}: {
  percent: number | null | undefined
  size?: number
  strokeWidth?: number
  label?: string
}) {
  const safe = percent === null || percent === undefined ? 0 : Math.max(0, Math.min(100, percent))
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (safe / 100) * circumference

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuenow={safe}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--bg-muted)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={safe === 100 ? 'var(--status-success)' : 'url(#ringGrad4sfl)'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-500 ease-out"
        />
        <defs>
          <linearGradient id="ringGrad4sfl" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#56ccf2" />
            <stop offset="55%" stopColor="#6355e8" />
            <stop offset="100%" stopColor="#d97ad8" />
          </linearGradient>
        </defs>
      </svg>
      <span className="font-mono-num absolute text-xs font-bold text-[var(--text-primary)]">
        {label ?? (percent === null || percent === undefined ? '—' : `${Math.round(percent)}%`)}
      </span>
    </div>
  )
}
