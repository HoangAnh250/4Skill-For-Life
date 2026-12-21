import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  LayoutDashboard,
  BookOpen,
  ClipboardCheck,
  Layers,
  CalendarDays,
  Bookmark,
  FolderArchive,
  Settings,
  ShieldCheck,
  Trash2,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  GraduationCap,
  ChevronLeft,
  ChevronRight,
  Search,
  Sparkles,
} from 'lucide-react'
import { learningService } from '@/api/service'
import { useUiStore } from '@/stores/useUiStore'
import { DevMockToolbar } from '@/components/dev/DevMockToolbar'
import { ToastViewport } from '@/components/feedback/StateViews'
import { cn } from '@/lib/cn'

const PRIMARY_NAV = [
  { to: '/', label: 'Tổng quan', icon: LayoutDashboard, end: true, phase: 1 },
  { to: '/courses', label: 'Khóa học', icon: BookOpen, end: false, phase: 1 },
  { to: '/practice', label: 'Luyện đề', icon: ClipboardCheck, end: false, phase: 1 },
  { to: '/flashcards', label: 'Flashcard', icon: Layers, end: false, phase: 1 },
  { to: '/planner', label: 'Lịch học', icon: CalendarDays, end: false, phase: 1 },
  { to: '/marks', label: 'Đã đánh dấu', icon: Bookmark, end: false, phase: 1 },
  { to: '/library', label: 'Kho tài liệu', icon: FolderArchive, end: false, phase: 1 },
]

const MOBILE_BOTTOM_NAV = PRIMARY_NAV.slice(0, 5) // Tổng quan, Khóa học, Luyện đề, Flashcard, Lịch học

export function AppShell() {
  const location = useLocation()
  const navigate = useNavigate()
  const [quickSearch, setQuickSearch] = useState('')
  const {
    theme,
    toggleTheme,
    sidebarCollapsed,
    toggleSidebar,
    mobileDrawerOpen,
    setMobileDrawerOpen,
  } = useUiStore()

  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: () => learningService.getProfile(),
  })

  useEffect(() => {
    setMobileDrawerOpen(false)
  }, [location.pathname, setMobileDrawerOpen])

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const q = quickSearch.trim()
    navigate(q ? `/courses?q=${encodeURIComponent(q)}` : '/courses')
  }

  const renderDarkNav = (collapsed: boolean) => (
    <div className="flex flex-1 flex-col justify-between overflow-y-auto py-4">
      <nav aria-label="Điều hướng chính" className={cn('space-y-1', collapsed ? 'px-2.5' : 'pl-5 pr-0')}>
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 py-2.5 text-[13.5px] font-medium transition-all duration-200',
                  collapsed
                    ? cn(
                        'justify-center rounded-2xl px-2',
                        isActive
                          ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] shadow-sm'
                          : 'text-[var(--sidebar-text)] hover:bg-white/10 hover:text-white',
                      )
                    : cn(
                        'pl-4 pr-4',
                        isActive
                          ? 'sidebar-active-pill font-semibold'
                          : 'rounded-l-full text-[var(--sidebar-text)] hover:bg-white/8 hover:text-white',
                      ),
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={cn(
                      'h-[18px] w-[18px] shrink-0 transition-transform duration-200 group-hover:scale-105',
                      isActive ? 'text-[var(--brand-primary)]' : 'text-[var(--sidebar-text-muted)] group-hover:text-white',
                    )}
                    strokeWidth={1.9}
                  />
                  {!collapsed && (
                    <span className="flex flex-1 items-center justify-between truncate">
                      <span className="truncate">{item.label}</span>
                      {item.phase > 1 && (
                        <span
                          className={cn(
                            'text-[10px] font-medium px-1.5 py-0.5 rounded-full',
                            isActive
                              ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                              : 'bg-white/10 text-[var(--sidebar-text-muted)]',
                          )}
                        >
                          Đ{item.phase}
                        </span>
                      )}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* Bottom utility links + Soft Glass Study Goal card */}
      <div className={cn('mt-6 space-y-4', collapsed ? 'px-2.5' : 'px-5')}>
        <div className="h-px bg-[var(--sidebar-divider)]" />

        <div className="space-y-1">
          <NavLink
            to="/trash"
            title={collapsed ? 'Thùng rác' : undefined}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-2xl px-3 py-2 text-[13px] font-medium transition-colors',
                isActive
                  ? 'bg-white/15 text-white'
                  : 'text-[var(--sidebar-text)] hover:bg-white/8 hover:text-white',
                collapsed && 'justify-center px-2',
              )
            }
          >
            <Trash2 className="h-[17px] w-[17px] shrink-0 text-[var(--sidebar-text-muted)]" />
            {!collapsed && <span className="truncate">Thùng rác</span>}
          </NavLink>

          {profile?.role === 'admin' && (
            <NavLink
              to="/admin"
              title={collapsed ? 'Quản trị' : undefined}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-2xl px-3 py-2 text-[13px] font-medium transition-colors',
                  isActive
                    ? 'bg-white/15 text-white'
                    : 'text-[var(--sidebar-text)] hover:bg-white/8 hover:text-white',
                  collapsed && 'justify-center px-2',
                )
              }
            >
              <ShieldCheck className="h-[17px] w-[17px] shrink-0 text-[#6be0f4]" />
              {!collapsed && <span className="truncate">Quản trị</span>}
            </NavLink>
          )}

          <NavLink
            to="/settings"
            title={collapsed ? 'Hồ sơ & Cài đặt' : undefined}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-2xl px-3 py-2 text-[13px] font-medium transition-colors',
                isActive
                  ? 'bg-white/15 text-white'
                  : 'text-[var(--sidebar-text)] hover:bg-white/8 hover:text-white',
                collapsed && 'justify-center px-2',
              )
            }
          >
            <Settings className="h-[17px] w-[17px] shrink-0 text-[var(--sidebar-text-muted)]" />
            {!collapsed && <span className="truncate">Hồ sơ & Cài đặt</span>}
          </NavLink>
        </div>

        {/* Soft Glass Goal Card (Figma sidebar bottom card motif) */}
        {!collapsed && (
          <div className="relative overflow-hidden rounded-[22px] bg-[var(--sidebar-bg-elevated)] p-4 border border-white/10">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-5 -top-5 h-20 w-20 rounded-full bg-gradient-to-br from-[#df89d6]/40 to-[#6be0f4]/35 blur-xl"
            />
            <div className="relative space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Sparkles className="h-3.5 w-3.5 text-[#f093c7]" />
                <span>Mục tiêu hôm nay</span>
              </div>
              <p className="text-[11.5px] leading-relaxed text-[var(--sidebar-text-muted)]">
                {profile?.dailyMinutes ?? 60} phút học · {profile?.dailyWords ?? 20} từ mới mỗi ngày.
              </p>
              <Link
                to="/lessons/00000000-0000-4000-8000-000000000004"
                className="mt-1 inline-flex items-center justify-center rounded-full px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 transition-opacity"
                style={{
                  background: 'linear-gradient(135deg, #df89d6 0%, #8670f8 100%)',
                }}
              >
                Vào học ngay
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  )

  return (
    /* Figma-inspired softly framed rounded window shell on desktop */
    <div className="min-h-screen lg:p-3">
      <div className="mx-auto flex min-h-screen lg:min-h-[calc(100vh-1.5rem)] w-full max-w-[1680px] overflow-x-clip lg:rounded-[28px] bg-[var(--bg-canvas)] text-[var(--text-primary)] lg:shadow-[var(--shadow-shell)] lg:border lg:border-white/60 dark:lg:border-white/10">
        {/* Desktop Anchored Dark Plum Sidebar with soft outer rounded left corners */}
        <aside
          className={cn(
            'hidden lg:flex lg:flex-col lg:shrink-0 bg-[var(--sidebar-bg)] text-white transition-[width] duration-200 sticky top-3 h-[calc(100vh-1.5rem)] rounded-l-[28px] z-20',
            sidebarCollapsed ? 'w-[78px]' : 'w-[248px]',
          )}
        >
          <div
            className={cn(
              'flex h-17 items-center px-5',
              sidebarCollapsed ? 'justify-center px-2' : 'justify-between',
            )}
          >
            <NavLink to="/" className="flex items-center gap-2.5 min-w-0">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-white shadow-md"
                style={{
                  background: 'linear-gradient(135deg, #6be0f4 0%, #7a68f6 60%, #e583c0 100%)',
                }}
              >
                <GraduationCap className="h-5 w-5" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold tracking-tight text-white">
                    4Skill For Life
                  </p>
                  <p className="truncate text-[10.5px] text-[var(--sidebar-text-muted)]">
                    TOEIC & Practical English
                  </p>
                </div>
              )}
            </NavLink>
            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label="Thu gọn thanh bên"
                className="rounded-full p-1.5 text-[var(--sidebar-text-muted)] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )}
          </div>

          {sidebarCollapsed && (
            <div className="flex justify-center pb-1">
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label="Mở rộng thanh bên"
                className="rounded-full p-1.5 text-[var(--sidebar-text-muted)] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            </div>
          )}

          {renderDarkNav(sidebarCollapsed)}
        </aside>

        {/* Mobile Drawer */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <aside className="relative z-10 flex w-66 flex-col rounded-r-[28px] bg-[var(--sidebar-bg)] text-white shadow-2xl">
              <div className="flex h-16 items-center justify-between px-5">
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-2xl text-white"
                    style={{
                      background: 'linear-gradient(135deg, #6be0f4 0%, #7a68f6 60%, #e583c0 100%)',
                    }}
                  >
                    <GraduationCap className="h-5 w-5" />
                  </div>
                  <span className="text-sm font-bold">4Skill For Life</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Đóng menu"
                  className="rounded-full p-1.5 text-[var(--sidebar-text-muted)] hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {renderDarkNav(false)}
            </aside>
          </div>
        )}

        {/* Main Workspace Column */}
        <div className="flex min-w-0 flex-1 flex-col lg:rounded-r-[30px]">
          <header className="sticky top-0 z-30 flex h-17 items-center justify-between gap-3 bg-[var(--bg-canvas)]/88 px-4 backdrop-blur-md lg:rounded-tr-[30px] lg:px-8">
            <div className="flex flex-1 items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Mở điều hướng"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)] shadow-[var(--shadow-pill)] lg:hidden cursor-pointer"
              >
                <Menu className="h-4.5 w-4.5" />
              </button>

              <div className="hidden sm:flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => navigate(-1)}
                  aria-label="Quay lại trang trước"
                  title="Quay lại"
                  className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] hover:shadow-xs transition-all cursor-pointer"
                >
                  <ChevronLeft className="h-4.5 w-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate(1)}
                  aria-label="Đi tới trang sau"
                  title="Đi tiếp"
                  className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] hover:shadow-xs transition-all cursor-pointer"
                >
                  <ChevronRight className="h-4.5 w-4.5" />
                </button>
              </div>

              <form onSubmit={handleGlobalSearch} className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="search"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Tìm nhanh khóa học, kỹ năng TOEIC..."
                  aria-label="Tìm nhanh khóa học"
                  className="h-10.5 w-full rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] pl-11 pr-4 text-sm text-[var(--text-primary)] shadow-[var(--shadow-pill)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-primary)] focus:outline-none transition-shadow"
                />
              </form>
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden sm:block">
                <DevMockToolbar />
              </div>
              <Link
                to="/marks"
                aria-label="Mục đã đánh dấu"
                title="Ghi chú & Đánh dấu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] shadow-[var(--shadow-pill)] hover:text-[var(--brand-primary)] hover:-translate-y-0.5 transition-all"
              >
                <Bookmark className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
                title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối (học đêm)'}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] shadow-[var(--shadow-pill)] hover:text-[var(--brand-primary)] hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </header>

          <main
            key={location.pathname}
            className="animate-page-in mx-auto w-full max-w-[1440px] flex-1 px-4 pb-24 pt-3 sm:px-5 lg:px-7 lg:pb-8 xl:px-9"
          >
            <Outlet />
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar (5 thumb-friendly primary destinations) */}
      <nav
        aria-label="Điều hướng nhanh trên điện thoại"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-default)] bg-[var(--bg-surface)]/95 backdrop-blur-md lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 px-1 py-1.5">
          {MOBILE_BOTTOM_NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 text-[10.5px] font-semibold transition-colors',
                    isActive
                      ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )
                }
              >
                <Icon className="h-5 w-5 shrink-0" strokeWidth={2} />
                <span className="truncate max-w-full">{item.label}</span>
              </NavLink>
            )
          })}
        </div>
      </nav>

      <ToastViewport />
    </div>
  )
}
