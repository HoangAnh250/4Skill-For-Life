import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Edit3,
  FileText,
  Folder as FolderIcon,
  FolderPlus,
  HardDrive,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import { sendUpload } from '@/api/upload'
import { API_MODE, learningService } from '@/api/service'
import type { Asset } from '@/api/types'
import { formatBytes, formatQuotaPercent } from '@/lib/format'
import { Badge, Button, Card, ProgressBar } from '@/components/ui/Primitives'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/feedback/StateViews'
import { useUiStore } from '@/stores/useUiStore'
import { cn } from '@/lib/cn'

interface QueuedUploadItem {
  file?: File
  localId: string
  originalName: string
  displayName: string
  relativePath: string
  mimeType: string
  bytes: number
  status: 'pending' | 'uploading' | 'done' | 'error'
  error?: string
}

export function LibraryPage() {
  const [selectedCourseId, setSelectedCourseId] = useState('00000000-0000-4000-8000-000000000001')
  const [folderTrail, setFolderTrail] = useState<Array<{ id: string | null; name: string }>>([
    { id: null, name: 'Gốc khóa học' },
  ])
  const [search, setSearch] = useState('')
  const [newFolderName, setNewFolderName] = useState('')
  const [renamingAsset, setRenamingAsset] = useState<Asset | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [uploadQueue, setUploadQueue] = useState<QueuedUploadItem[]>([])
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const folderInputRef = useRef<HTMLInputElement | null>(null)
  const queryClient = useQueryClient()
  const pushToast = useUiStore((s) => s.pushToast)

  const currentFolderId = folderTrail[folderTrail.length - 1]?.id ?? null

  const coursesQuery = useQuery({
    queryKey: ['courses', { tab: 'all' }],
    queryFn: () => learningService.listCourses({ tab: 'all' }),
  })

  const usageQuery = useQuery({
    queryKey: ['usage'],
    queryFn: () => learningService.getUsage(),
  })

  const libraryQuery = useQuery({
    queryKey: ['library', selectedCourseId, currentFolderId, search],
    queryFn: () =>
      learningService.browseLibrary(selectedCourseId, currentFolderId, search.trim() || undefined),
    enabled: Boolean(selectedCourseId),
  })

  const createFolderMutation = useMutation({
    mutationFn: () =>
      learningService.createFolder(selectedCourseId, {
        name: newFolderName.trim(),
        parentId: currentFolderId,
      }),
    onSuccess: (folder) => {
      setNewFolderName('')
      void queryClient.invalidateQueries({ queryKey: ['library', selectedCourseId] })
      pushToast({ tone: 'success', title: `Đã tạo thư mục "${folder.name}"` })
    },
  })

  const renameMutation = useMutation({
    mutationFn: ({ asset, displayName }: { asset: Asset; displayName: string }) =>
      learningService.editAsset(asset.id, { displayName, folderId: asset.folderId }),
    onSuccess: () => {
      setRenamingAsset(null)
      void queryClient.invalidateQueries({ queryKey: ['library', selectedCourseId] })
      pushToast({ tone: 'success', title: 'Đã đổi tên hiển thị (giữ nguyên originalName)' })
    },
  })

  const deleteAssetMutation = useMutation({
    mutationFn: (assetId: string) => learningService.deleteAsset(assetId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['library', selectedCourseId] })
      void queryClient.invalidateQueries({ queryKey: ['trash'] })
      pushToast({
        tone: 'warning',
        title: 'Đã chuyển tệp vào Thùng rác',
        description: 'Tệp vẫn tính dung lượng và có thể khôi phục trong 15 ngày (R35).',
      })
    },
  })

  const enqueueBrowserFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return
    const items: QueuedUploadItem[] = Array.from(files).map((f) => {
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name
      return {
        localId: crypto.randomUUID(),
        file: f,
        originalName: f.name,
        displayName: f.name.replace(/\.[^.]+$/, ''),
        relativePath: rel,
        mimeType: /\.csv$/i.test(f.name) ? 'text/csv' : f.type || 'application/octet-stream',
        bytes: API_MODE === 'http' ? f.size : f.size || 250_000,
        status: 'pending',
      }
    })
    setUploadQueue((prev) => [...prev, ...items])
    setUploadDialogOpen(true)
  }

  const enqueueTestDuplicateNames = () => {
    setUploadQueue([
      {
        localId: crypto.randomUUID(),
        originalName: 'de_thi.pdf',
        displayName: 'Đề thi Day 03 (đã sửa tên hiển thị)',
        relativePath: 'Day 03/de_thi.pdf',
        mimeType: 'application/pdf',
        bytes: 850_000,
        status: 'pending',
      },
      {
        localId: crypto.randomUUID(),
        originalName: 'de_thi.pdf',
        displayName: 'Đề thi Day 04 (trùng tên gốc khác thư mục)',
        relativePath: 'Day 04/de_thi.pdf',
        mimeType: 'application/pdf',
        bytes: 920_000,
        status: 'pending',
      },
    ])
    setUploadDialogOpen(true)
  }

  const enqueueTest5MbNearLimit = () => {
    setUploadQueue([
      {
        localId: crypto.randomUUID(),
        originalName: 'listening-full-test-5mb.mp3',
        displayName: 'Audio 5 MB (kiểm tra hạn mức cá nhân 1 GB)',
        relativePath: 'listening-full-test-5mb.mp3',
        mimeType: 'audio/mpeg',
        bytes: 5_200_000,
        status: 'pending',
      },
    ])
    setUploadDialogOpen(true)
  }

  const uploadSingleItem = async (item: QueuedUploadItem) => {
    setUploadQueue((prev) =>
      prev.map((q) => (q.localId === item.localId ? { ...q, status: 'uploading', error: undefined } : q)),
    )
    try {
      const upload = await learningService.prepareUpload(selectedCourseId, {
        displayName: item.displayName.trim() || item.originalName,
        folderId: currentFolderId,
        originalName: item.originalName,
        relativePath: item.relativePath,
        mimeType: item.mimeType,
        bytes: item.bytes,
      })
      await sendUpload(upload, item.file)
      setUploadQueue((prev) =>
        prev.map((q) => (q.localId === item.localId ? { ...q, status: 'done' } : q)),
      )
      void queryClient.invalidateQueries({ queryKey: ['library', selectedCourseId] })
      void queryClient.invalidateQueries({ queryKey: ['usage'] })
    } catch (err) {
      setUploadQueue((prev) =>
        prev.map((q) =>
          q.localId === item.localId
            ? {
                ...q,
                status: 'error',
                error: err instanceof Error ? err.message : 'Tải lên thất bại.',
              }
            : q,
        ),
      )
    }
  }

  const uploadAllPending = async () => {
    const targets = uploadQueue.filter((q) => q.status === 'pending' || q.status === 'error')
    for (const item of targets) {
      await uploadSingleItem(item)
    }
  }

  const usage = usageQuery.data
  const personalUsedTotal = usage ? usage.personal.usedBytes + usage.personal.reservedBytes : 0
  const personalRemaining = usage ? Math.max(0, usage.personal.limitBytes - personalUsedTotal) : 0
  const personalQuota = usage
    ? formatQuotaPercent(personalUsedTotal, usage.personal.limitBytes)
    : { rawPercent: 0, label: '0%' }

  const systemUsedTotal = usage ? usage.system.usedBytes + usage.system.reservedBytes : 0
  const systemRemaining = usage ? Math.max(0, usage.system.limitBytes - systemUsedTotal) : 0
  const systemQuota = usage
    ? formatQuotaPercent(systemUsedTotal, usage.system.limitBytes)
    : { rawPercent: 0, label: '0%' }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Kho tài liệu
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Duyệt theo thư mục khóa học, tải nhiều file hoặc cả thư mục giữ cấu trúc con và đổi tên hiển thị từng file.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/trash">
            <Button variant="outline" size="sm">
              <Trash2 className="h-3.5 w-3.5" />
              Thùng rác (15 ngày)
            </Button>
          </Link>
          <Button size="sm" onClick={() => fileInputRef.current?.click()}>
            <UploadCloud className="h-3.5 w-3.5" />
            Tải nhiều file
          </Button>
          <Button size="sm" variant="secondary" onClick={() => folderInputRef.current?.click()}>
            <FolderPlus className="h-3.5 w-3.5" />
            Tải cả thư mục
          </Button>
          {API_MODE === 'mock' && (
            <details className="relative">
              <summary className="inline-flex h-8.5 list-none items-center gap-1.5 rounded-full border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] cursor-pointer select-none">
                Công cụ test (Mock) ▾
              </summary>
              <div className="absolute right-0 z-20 mt-2 w-56 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-2 shadow-xl space-y-1">
                <button
                  type="button"
                  onClick={enqueueTestDuplicateNames}
                  className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
                >
                  Test 2 file trùng tên
                </button>
                <button
                  type="button"
                  onClick={enqueueTest5MbNearLimit}
                  className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
                >
                  Test file 5 MB (vượt hạn mức)
                </button>
              </div>
            </details>
          )}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              enqueueBrowserFiles(e.target.files)
              e.target.value = ''
            }}
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            webkitdirectory=""
            className="hidden"
            onChange={(e) => {
              enqueueBrowserFiles(e.target.files)
              e.target.value = ''
            }}
          />
        </div>
      </div>

      {/* Dual Quota Cards (1 GB personal / 9 GB system, decimal SI units, warning >= 80%) */}
      {usage && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card className="p-4 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                <HardDrive className="h-4 w-4 text-[var(--brand-primary)]" />
                Hạn mức cá nhân ({formatBytes(usage.personal.limitBytes)})
              </span>
              {personalQuota.rawPercent >= 80 && (
                <Badge tone="danger">
                  <AlertTriangle className="h-3 w-3" /> Sắp đầy ({personalQuota.label})
                </Badge>
              )}
            </div>
            <ProgressBar
              percent={personalQuota.rawPercent}
              tone={personalQuota.rawPercent >= 90 ? 'danger' : personalQuota.rawPercent >= 80 ? 'warning' : 'default'}
              label={
                <>
                  <span className="font-mono-num text-[var(--text-secondary)]">
                    {formatBytes(personalUsedTotal)} / {formatBytes(usage.personal.limitBytes)} · Còn trống{' '}
                    <strong className="text-[var(--text-primary)]">{formatBytes(personalRemaining)}</strong>
                  </span>
                  <span className="font-mono-num font-bold">{personalQuota.label}</span>
                </>
              }
            />
          </Card>

          <Card className="p-4 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                <HardDrive className="h-4 w-4 text-[var(--brand-secondary)]" />
                Hạn mức toàn hệ thống ({formatBytes(usage.system.limitBytes)})
              </span>
              {systemQuota.rawPercent >= 80 && <Badge tone="warning">Cảnh báo {systemQuota.label}</Badge>}
            </div>
            <ProgressBar
              percent={systemQuota.rawPercent}
              tone={systemQuota.rawPercent >= 90 ? 'danger' : systemQuota.rawPercent >= 80 ? 'warning' : 'default'}
              label={
                <>
                  <span className="font-mono-num text-[var(--text-secondary)]">
                    {formatBytes(systemUsedTotal)} / {formatBytes(usage.system.limitBytes)} · Còn trống{' '}
                    <strong className="text-[var(--text-primary)]">{formatBytes(systemRemaining)}</strong>
                  </span>
                  <span className="font-mono-num font-bold">{systemQuota.label}</span>
                </>
              }
            />
          </Card>
        </div>
      )}

      {/* Course Selector + Breadcrumb + Search + New Folder */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedCourseId}
              onChange={(e) => {
                setSelectedCourseId(e.target.value)
                setFolderTrail([{ id: null, name: 'Gốc khóa học' }])
              }}
              aria-label="Chọn khóa học"
              className="h-10 rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 text-sm font-semibold text-[var(--text-primary)]"
            >
              {(coursesQuery.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  Khóa: {c.title}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Tìm tên file hoặc đường dẫn"
                placeholder="Tìm tên file hoặc đường dẫn..."
                className="h-10 rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] pl-9 pr-4 text-sm"
              />
            </div>
          </div>

          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (!newFolderName.trim()) return
              createFolderMutation.mutate()
            }}
          >
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              aria-label="Tên thư mục con mới"
              placeholder="Tạo thư mục con..."
              className="h-9 rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 text-xs"
            />
            <Button size="sm" variant="outline" type="submit">
              + Thư mục
            </Button>
          </form>
        </div>

        {/* Breadcrumb */}
        <div className="flex flex-wrap items-center gap-1 border-t border-[var(--border-default)] pt-2.5 text-xs">
          {folderTrail.map((crumb, idx) => (
            <span key={`${crumb.id ?? 'root'}-${idx}`} className="inline-flex items-center gap-1">
              {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />}
              <button
                type="button"
                onClick={() => setFolderTrail((prev) => prev.slice(0, idx + 1))}
                className={cn(
                  'rounded-full px-2.5 py-0.5 font-medium cursor-pointer',
                  idx === folderTrail.length - 1
                    ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]',
                )}
              >
                {crumb.name}
              </button>
            </span>
          ))}
        </div>
      </Card>

      {/* Folders & Files List */}
      {libraryQuery.isLoading ? (
        <PageSkeleton cards={2} />
      ) : libraryQuery.isError ? (
        <ErrorState
          message={libraryQuery.error instanceof Error ? libraryQuery.error.message : 'Không thể tải kho tài liệu.'}
          onRetry={() => void libraryQuery.refetch()}
        />
      ) : (libraryQuery.data?.folders.length ?? 0) === 0 && (libraryQuery.data?.files.length ?? 0) === 0 ? (
        <EmptyState
          title="Thư mục này đang trống"
          description="Hãy tải lên nhiều file, tải cả thư mục hoặc tạo thư mục con mới."
          action={
            <Button onClick={() => fileInputRef.current?.click()}>
              <UploadCloud className="h-4 w-4" /> Tải file lên
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="divide-y divide-[var(--border-default)]">
            {libraryQuery.data!.folders.map((folder) => (
              <button
                key={folder.id}
                type="button"
                onClick={() => setFolderTrail((prev) => [...prev, { id: folder.id, name: folder.name }])}
                className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-[var(--bg-muted)]/45 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <FolderIcon className="h-5 w-5 text-[var(--brand-primary)]" />
                  <span className="font-semibold text-[var(--text-primary)]">{folder.name}</span>
                </div>
                <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
              </button>
            ))}

            {libraryQuery.data!.files.map((asset) => (
              <div
                key={asset.id}
                className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between hover:bg-[var(--bg-muted)]/35"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <FileText className="mt-0.5 h-5 w-5 shrink-0 text-[var(--brand-secondary)]" />
                  <div className="min-w-0">
                    {renamingAsset?.id === asset.id ? (
                      <form
                        className="flex items-center gap-1.5"
                        onSubmit={(e) => {
                          e.preventDefault()
                          renameMutation.mutate({ asset, displayName: renameValue })
                        }}
                      >
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          className="h-8 rounded-xl border border-[var(--brand-primary)] bg-[var(--bg-canvas)] px-2.5 text-xs"
                        />
                        <Button size="sm" type="submit">Lưu</Button>
                        <Button size="sm" variant="ghost" onClick={() => setRenamingAsset(null)}>Hủy</Button>
                      </form>
                    ) : (
                      <p className="font-semibold text-[var(--text-primary)] truncate" title={asset.displayName}>
                        {asset.displayName}
                      </p>
                    )}
                    <p className="text-xs text-[var(--text-muted)] font-mono-num truncate">
                      Tên gốc: {asset.originalName} · Đường dẫn: {asset.relativePath} · {formatBytes(asset.bytes)} ·{' '}
                      <span className="uppercase">{asset.provider}</span>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingAsset(asset)
                      setRenameValue(asset.displayName)
                    }}
                    aria-label="Đổi tên hiển thị"
                    className="rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteAssetMutation.mutate(asset.id)}
                    aria-label="Xóa vào thùng rác"
                    className="rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Upload Dialog (R14: Always lets user rename displayName per file, keeps originalName & relativePath, per-file retry) */}
      {uploadDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/45 backdrop-blur-[2px]" onClick={() => setUploadDialogOpen(false)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Hộp thoại tải lên tài liệu"
            className="relative z-10 flex max-h-[85vh] w-full max-w-2xl flex-col rounded-[26px] border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-default)] px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Xác nhận tải lên ({uploadQueue.length} tệp)
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Thư mục đích: <strong>{folderTrail.map((f) => f.name).join(' / ')}</strong> · Tên gốc trên máy được giữ nguyên.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadDialogOpen(false)}
                aria-label="Đóng"
                className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              {uploadQueue.map((item) => (
                <div
                  key={item.localId}
                  className={cn(
                    'rounded-2xl border p-4 space-y-2',
                    item.status === 'error'
                      ? 'border-[var(--status-danger)] bg-[var(--status-danger-bg)]/40'
                      : item.status === 'done'
                        ? 'border-[var(--status-success)]/40 bg-[var(--status-success-bg)]/30'
                        : 'border-[var(--border-default)] bg-[var(--bg-canvas)]',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex-1 space-y-1">
                      <label className="text-[11px] font-semibold text-[var(--text-muted)]">
                        Tên hiển thị (có thể sửa):
                      </label>
                      <input
                        type="text"
                        disabled={item.status === 'done' || item.status === 'uploading'}
                        value={item.displayName}
                        onChange={(e) =>
                          setUploadQueue((prev) =>
                            prev.map((q) =>
                              q.localId === item.localId ? { ...q, displayName: e.target.value } : q,
                            ),
                          )
                        }
                        className="h-9 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm font-medium"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setUploadQueue((prev) => prev.filter((q) => q.localId !== item.localId))
                      }
                      aria-label="Bỏ tệp này"
                      className="rounded-full p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num text-[var(--text-muted)]">
                    <span>
                      Gốc: {item.originalName} · Path: {item.relativePath} · {formatBytes(item.bytes)}
                    </span>
                    {item.status === 'done' && (
                      <Badge tone="success">
                        <CheckCircle2 className="h-3 w-3" /> Đã tải xong
                      </Badge>
                    )}
                    {item.status === 'uploading' && <Badge tone="info">Đang tải lên...</Badge>}
                    {item.status === 'error' && (
                      <Button size="sm" variant="outline" onClick={() => void uploadSingleItem(item)}>
                        <RefreshCw className="h-3 w-3" /> Thử lại file này
                      </Button>
                    )}
                  </div>

                  {item.error && (
                    <p className="text-xs font-medium text-[var(--status-danger)]">{item.error}</p>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-[var(--border-default)] px-6 py-4">
              <span className="font-mono-num text-xs text-[var(--text-secondary)]">
                Tổng tải thêm:{' '}
                <strong>
                  {formatBytes(uploadQueue.reduce((sum, q) => sum + q.bytes, 0))}
                </strong>
              </span>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setUploadDialogOpen(false)}>
                  Đóng
                </Button>
                <Button
                  disabled={uploadQueue.every((q) => q.status === 'done')}
                  onClick={() => void uploadAllPending()}
                >
                  <UploadCloud className="h-4 w-4" />
                  Bắt đầu tải lên
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
