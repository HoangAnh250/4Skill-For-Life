import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { FlaskConical, RotateCcw, ChevronDown, ChevronUp } from 'lucide-react'
import { API_MODE } from '@/api/service'
import { useUiStore } from '@/stores/useUiStore'
import { useMediaStore } from '@/stores/useMediaStore'
import type { MockPersona } from '@/api/mock/scenarios'
import { Badge, Button } from '@/components/ui/Primitives'
import { cn } from '@/lib/cn'

export function DevMockToolbar() {
  const [open, setOpen] = useState(false)
  const queryClient = useQueryClient()
  const { scenarios, patchScenarios, resetAllMock, pushToast } = useUiStore()
  const stopAllMedia = useMediaStore((s) => s.stopAll)

  if (!import.meta.env.DEV || API_MODE !== 'mock') return null

  const applyPatch = (patch: Parameters<typeof patchScenarios>[0], msg: string) => {
    patchScenarios(patch)
    if (patch.forceForbidden) {
      stopAllMedia()
    }
    void queryClient.invalidateQueries()
    pushToast({ tone: 'info', title: 'Cập nhật kịch bản Mock', description: msg })
  }

  const handleReset = () => {
    resetAllMock()
    stopAllMedia()
    void queryClient.invalidateQueries()
    pushToast({
      tone: 'success',
      title: 'Đã đặt lại dữ liệu Mock',
      description: 'Khôi phục trạng thái ban đầu từ handoff/fixtures.json.',
    })
  }

  const activeFlags = [
    scenarios.persona !== 'owner' && `Vai trò: ${scenarios.persona}`,
    scenarios.emptyCourses && 'Khóa rỗng',
    scenarios.emptyDashboard && 'Dashboard rỗng',
    scenarios.forceForbidden && 'Lỗi 403',
    scenarios.simulateExpiredMediaOnce && 'Media hết hạn',
    scenarios.simulateNetworkError && 'Lỗi mạng',
    scenarios.longTitlesStress && 'Tên dài',
  ].filter(Boolean) as string[]

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium shadow-[var(--shadow-pill)] transition-all cursor-pointer',
          activeFlags.length > 0
            ? 'border-[var(--status-warning)] bg-[var(--status-warning-bg)] text-[var(--status-warning)]'
            : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
        )}
        aria-expanded={open}
        aria-label="Mở bảng điều khiển kịch bản Mock"
      >
        <FlaskConical className="h-3.5 w-3.5" />
        <span>Mock Dev</span>
        {activeFlags.length > 0 && (
          <Badge tone="warning" className="px-1.5 py-0 text-[10px]">
            {activeFlags.length}
          </Badge>
        )}
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-80 rounded-[24px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 shadow-2xl">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-default)] pb-2.5">
            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Kịch bản kiểm thử Đợt 1 (Mock)
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                API Contract v1.0.0 · fixtures.json
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={handleReset} title="Khôi phục fixture gốc">
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          </div>

          <div className="mt-3 space-y-3 text-xs">
            <div>
              <p className="mb-1.5 font-medium text-[var(--text-secondary)]">
                Phiên người dùng (so sánh quyền)
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['owner', 'viewer', 'admin'] as MockPersona[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => applyPatch({ persona: p }, `Đang mô phỏng vai trò: ${p.toUpperCase()}`)}
                    className={cn(
                      'rounded-lg border px-2 py-1.5 font-medium capitalize cursor-pointer transition-colors',
                      scenarios.persona === p
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                        : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]',
                    )}
                  >
                    {p === 'owner' ? 'Chủ khóa' : p === 'viewer' ? 'Viewer' : 'Admin'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 border-t border-[var(--border-default)] pt-2.5">
              <p className="font-medium text-[var(--text-secondary)]">Trạng thái nghiệm thu</p>

              <ToggleRow
                label="Thư viện khóa trống (empty)"
                checked={scenarios.emptyCourses}
                onChange={(v) => applyPatch({ emptyCourses: v }, v ? 'Bật danh sách khóa trống' : 'Tắt danh sách khóa trống')}
              />
              <ToggleRow
                label="Dashboard trống (chưa có lịch sử)"
                checked={scenarios.emptyDashboard}
                onChange={(v) => applyPatch({ emptyDashboard: v }, v ? 'Bật Dashboard trống' : 'Tắt Dashboard trống')}
              />
              <ToggleRow
                label="Lỗi 403 mất quyền khi học"
                checked={scenarios.forceForbidden}
                onChange={(v) => applyPatch({ forceForbidden: v }, v ? 'Kích hoạt lỗi 403 — dừng phát & đóng tài nguyên' : 'Đã tắt mô phỏng 403')}
              />
              <ToggleRow
                label="Link media hết hạn (xin lại 1 lần)"
                checked={scenarios.simulateExpiredMediaOnce}
                onChange={(v) => applyPatch({ simulateExpiredMediaOnce: v }, v ? 'Bật mô phỏng URL media hết hạn' : 'Tắt mô phỏng URL hết hạn')}
              />
              <ToggleRow
                label="Lỗi mạng (kiểm tra nút Thử lại)"
                checked={scenarios.simulateNetworkError}
                onChange={(v) => applyPatch({ simulateNetworkError: v }, v ? 'Bật mô phỏng lỗi mạng' : 'Tắt mô phỏng lỗi mạng')}
              />
              <ToggleRow
                label="Tên khóa / bài siêu dài"
                checked={scenarios.longTitlesStress}
                onChange={(v) => applyPatch({ longTitlesStress: v }, v ? 'Bật kiểm tra tên dài' : 'Tắt kiểm tra tên dài')}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <label className="flex items-center justify-between gap-2 py-1 cursor-pointer select-none">
      <span className="text-[var(--text-primary)]">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-[var(--brand-primary)] cursor-pointer"
      />
    </label>
  )
}

