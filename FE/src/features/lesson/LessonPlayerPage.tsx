import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowLeftRight,
  Columns2,
  Crown,
  Eye,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  PlayCircle,
  Sun,
} from 'lucide-react'
import { learningService } from '@/api/service'
import { isApiError, type Activity, type Mark, type MarkInput, type Preferences } from '@/api/types'
import { canReorderCourse, isCourseOwner } from '@/lib/permissions'
import { useActiveStudyTimer } from '@/lib/studyTimer'
import { useUiStore } from '@/stores/useUiStore'
import { useMediaStore } from '@/stores/useMediaStore'
import { DevMockToolbar } from '@/components/dev/DevMockToolbar'
import {
  ErrorState,
  ForbiddenState,
  PageSkeleton,
  ToastViewport,
} from '@/components/feedback/StateViews'
import { Badge, Button } from '@/components/ui/Primitives'
import { getResourceKey, ResourceViewer } from './ResourceViewer'
import { LessonSidePanel } from './LessonSidePanel'
import { cn } from '@/lib/cn'

export function LessonPlayerPage() {
  const { lessonId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { theme, toggleTheme, pushToast } = useUiStore()
  const stopAllMedia = useMediaStore((s) => s.stopAll)

  // Local player states — preserve selected resource/track index per activityId!
  const [primaryActivityId, setPrimaryActivityId] = useState<string>('')
  const [resIndexByActivity, setResIndexByActivity] = useState<Record<string, number>>({})

  const [splitEnabled, setSplitEnabled] = useState<boolean>(false)
  const [secondaryActivityId, setSecondaryActivityId] = useState<string>('')

  const getResIndex = (actId?: string) => (actId ? (resIndexByActivity[actId] ?? 0) : 0)
  const setResIndexFor = (actId: string, idx: number) => {
    setResIndexByActivity((prev) => ({ ...prev, [actId]: idx }))
  }

  // Persistent PDF pages keyed by assetId so switching Audio Track 2 → 10 keeps PDF page intact!
  const [pdfPages, setPdfPages] = useState<Record<string, number>>({})
  const [splitPercent, setSplitPercent] = useState<number>(52)
  const [sidePanelVisible, setSidePanelVisible] = useState<boolean>(true)
  const [mobilePane, setMobilePane] = useState<'content' | 'side'>('content')
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true,
  )
  const [runtimeForbidden, setRuntimeForbidden] = useState<string | null>(null)
  const autoSplitAppliedForLessonRef = useRef<string>('')
  const hydratedLessonRef = useRef<string>('')
  const runIdPromiseRef = useRef<Promise<string> | null>(null)
  const resolvedRunIdRef = useRef<string | null>(null)
  const isAudioPlaying = useMediaStore((s) => s.isPlaying)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches)
    setIsDesktop(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const splitContainerRef = useRef<HTMLDivElement | null>(null)
  const draggingRef = useRef(false)

  const profileQuery = useQuery({
    queryKey: ['profile'],
    queryFn: () => learningService.getProfile(),
  })

  const prefsQuery = useQuery({
    queryKey: ['preferences'],
    queryFn: () => learningService.getPreferences(),
  })

  const lessonQuery = useQuery({
    queryKey: ['lesson', lessonId],
    queryFn: () => learningService.getLesson(lessonId),
    enabled: Boolean(lessonId),
    retry: false,
  })

  const courseId = lessonQuery.data?.courseId

  const outlineQuery = useQuery({
    queryKey: ['outline', courseId],
    queryFn: () => learningService.getOutline(courseId!),
    enabled: Boolean(courseId),
    retry: false,
  })

  const marksQuery = useQuery({
    queryKey: ['marks', lessonId],
    queryFn: () => learningService.listMarks(lessonId),
    enabled: Boolean(lessonId),
  })

  // Sync splitPercent from Preferences
  useEffect(() => {
    if (prefsQuery.data?.splitPercent) {
      setSplitPercent(prefsQuery.data.splitPercent)
    }
  }, [prefsQuery.data?.splitPercent])

  // Reset runtime forbidden & stop media when navigating to a new lesson
  useEffect(() => {
    setRuntimeForbidden(null)
    setSplitEnabled(false)
    setSidePanelVisible(true)
    setResIndexByActivity({})
    setPdfPages({})
    autoSplitAppliedForLessonRef.current = ''
    hydratedLessonRef.current = ''
    runIdPromiseRef.current = null
    resolvedRunIdRef.current = null
    stopAllMedia()
  }, [lessonId, stopAllMedia])

  // Stop audio immediately when 403 occurs
  useEffect(() => {
    if (
      runtimeForbidden ||
      (lessonQuery.isError && isApiError(lessonQuery.error) && lessonQuery.error.status === 403)
    ) {
      stopAllMedia()
    }
  }, [runtimeForbidden, lessonQuery.isError, lessonQuery.error, stopAllMedia])

  const activities = lessonQuery.data?.activities ?? []

  // Keep resolvedRunIdRef synced with latest lessonQuery runId
  useEffect(() => {
    if (lessonQuery.data?.runId) {
      resolvedRunIdRef.current = lessonQuery.data.runId
    }
  }, [lessonQuery.data?.runId])

  // C07: Hydrate per-resource selected track/PDF and saved positionMs/page on lesson load / F5 / device switch
  useEffect(() => {
    const lesson = lessonQuery.data
    if (!lesson || lesson.id !== lessonId || hydratedLessonRef.current === lessonId) return
    hydratedLessonRef.current = lessonId

    const nextResIdx: Record<string, number> = {}
    const nextPdfPages: Record<string, number> = {}
    const mediaStore = useMediaStore.getState()

    for (const act of lesson.activities) {
      const resources = act.resources ?? []
      if (resources.length === 0) continue

      const progressByRid = new Map(
        (act.resourceProgress ?? []).map((rp) => [rp.resourceId, rp]),
      )

      // Determine active resource index: use lastResourceId if still valid; if removed, pick first valid (0)
      let chosenIdx = 0
      if (act.lastResourceId) {
        const matchIdx = resources.findIndex((r) => r.resourceId === act.lastResourceId)
        chosenIdx = matchIdx >= 0 ? matchIdx : 0
      }
      nextResIdx[act.id] = chosenIdx

      // Seed each valid resource's own saved positionMs / page (never carry over a deleted resource's position!)
      resources.forEach((res, idx) => {
        const resKey = getResourceKey(act.id, res, idx)
        const rp = res.resourceId ? progressByRid.get(res.resourceId) : undefined
        if (res.kind === 'pdf') {
          if (rp?.page && rp.page >= 1) {
            nextPdfPages[resKey] = rp.page
          } else if (!act.resourceProgress?.length && idx === chosenIdx && act.page && act.page >= 1) {
            nextPdfPages[resKey] = act.page
          }
        } else if (res.kind === 'audio') {
          if (rp?.positionMs !== undefined && rp.positionMs >= 0) {
            mediaStore.setTrackPosition(resKey, rp.positionMs / 1000, res.durationSeconds)
          } else if (
            !act.resourceProgress?.length &&
            idx === chosenIdx &&
            act.positionMs !== undefined &&
            act.positionMs >= 0
          ) {
            mediaStore.setTrackPosition(resKey, act.positionMs / 1000, res.durationSeconds)
          }
        }
      })
    }

    setResIndexByActivity((prev) => ({ ...nextResIdx, ...prev }))
    if (Object.keys(nextPdfPages).length > 0) {
      setPdfPages((prev) => ({ ...nextPdfPages, ...prev }))
    }
  }, [lessonQuery.data, lessonId])

  // Smart default Split View:
  // 1) Listening (ACT02 Audio + ACT03 PDF): Audio on LEFT (36%), PDF on RIGHT (64%)
  // 2) Speaking / Writing (ACT03 PDF + ACT11/ACT12): PDF guide on LEFT (46%), Practice pane on RIGHT (54%)
  useEffect(() => {
    if (activities.length === 0) return
    if (autoSplitAppliedForLessonRef.current !== lessonId) {
      autoSplitAppliedForLessonRef.current = lessonId
      const audioAct = activities.find((a) => a.type === 'ACT02')
      const pdfAct = activities.find((a) => a.type === 'ACT03')
      const skillAct = activities.find((a) => a.type === 'ACT11' || a.type === 'ACT12')
      if (audioAct && pdfAct && !searchParams.get('activityId')) {
        setPrimaryActivityId(audioAct.id)
        setSecondaryActivityId(pdfAct.id)
        setSplitEnabled(true)
        setSplitPercent(36)
        return
      }
      if (pdfAct && skillAct && !searchParams.get('activityId')) {
        setPrimaryActivityId(pdfAct.id)
        setSecondaryActivityId(skillAct.id)
        setSplitEnabled(true)
        setSplitPercent(46)
        return
      }
    }

    const paramActId = searchParams.get('activityId')
    const paramPage = Number(searchParams.get('page'))
    const paramResIdx = Number(searchParams.get('resourceIndex'))

    const exists = activities.some((a) => a.id === primaryActivityId)
    if (!exists) {
      const targetAct =
        (paramActId ? activities.find((a) => a.id === paramActId) : undefined) ?? activities[0]
      setPrimaryActivityId(targetAct.id)
      if (Number.isFinite(paramResIdx) && paramResIdx >= 0) {
        setResIndexFor(targetAct.id, paramResIdx)
      }
      const resIdx = Number.isFinite(paramResIdx) && paramResIdx >= 0 ? paramResIdx : 0
      if (Number.isFinite(paramPage) && paramPage > 0) {
        const res = targetAct.resources[resIdx]
        if (res) {
          const rKey = getResourceKey(targetAct.id, res, resIdx)
          setPdfPages((prev) => ({ ...prev, [rKey]: paramPage }))
        }
      }
    }
    const secExists = activities.some((a) => a.id === secondaryActivityId)
    if (!secExists) {
      setSecondaryActivityId(activities[1]?.id ?? activities[0].id)
    }
  }, [activities, primaryActivityId, secondaryActivityId, searchParams, lessonId])

  const savePrefsMutation = useMutation({
    mutationFn: (next: Preferences) => learningService.savePreferences(next),
    onSuccess: (saved) => queryClient.setQueryData(['preferences'], saved),
  })

  const startRunMutation = useMutation({
    mutationFn: () =>
      learningService.startRun(courseId!, {
        kind: 'course',
        targetId: courseId!,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['lesson', lessonId] })
      pushToast({
        tone: 'success',
        title: 'Đã bắt đầu lượt học mới',
        description: 'Tiến độ và thời gian học sẽ được lưu tự động.',
      })
    },
  })

  const ensureActiveRunId = useCallback(async (): Promise<string> => {
    const existing = resolvedRunIdRef.current ?? lessonQuery.data?.runId
    if (existing) return existing
    if (!courseId) return crypto.randomUUID()
    if (!runIdPromiseRef.current) {
      runIdPromiseRef.current = learningService
        .startRun(courseId, { kind: 'course', targetId: courseId })
        .then((run) => {
          resolvedRunIdRef.current = run.id
          return run.id
        })
        .finally(() => {
          runIdPromiseRef.current = null
        })
    }
    return runIdPromiseRef.current
  }, [courseId, lessonQuery.data?.runId])

  // Single active study timer per LessonPlayerPage so Split View NEVER double-counts elapsedSeconds (C07)
  const studyTimer = useActiveStudyTimer({
    enabled: Boolean(lessonQuery.data) && !runtimeForbidden,
    allowBackgroundMedia: isAudioPlaying,
    flushIntervalSeconds: 60,
    onPeriodicFlush: async (elapsedSeconds, eventId) => {
      const targetAct = activities.find((a) => a.id === primaryActivityId) ?? activities[0]
      if (!targetAct) return
      const runId = await ensureActiveRunId()
      const resIdx = getResIndex(targetAct.id)
      const res = targetAct.resources[resIdx]
      const resKey = res ? getResourceKey(targetAct.id, res, resIdx) : undefined
      const page = res?.kind === 'pdf' && resKey ? (pdfPages[resKey] ?? 1) : undefined
      const posSec =
        res?.kind === 'audio' && resKey
          ? useMediaStore.getState().positionsByAssetId[resKey]
          : undefined
      await learningService.saveProgress(targetAct.id, {
        runId,
        eventId,
        elapsedSeconds,
        ...(res?.resourceId ? { resourceId: res.resourceId } : {}),
        ...(page !== undefined ? { page } : {}),
        ...(posSec !== undefined ? { positionMs: Math.round(posSec * 1000) } : {}),
        action: 'save',
      })
    },
  })

  const saveProgressMutation = useMutation({
    mutationFn: async ({
      activity,
      action,
      page,
      positionMs,
      resourceId,
    }: {
      activity: Activity
      action: 'save' | 'complete' | 'reopen'
      page?: number
      positionMs?: number
      resourceId?: string
    }) => {
      const activeRunId = await ensureActiveRunId()
      const elapsedSeconds = studyTimer.consumeSeconds()
      const eventId = crypto.randomUUID()
      try {
        return await learningService.saveProgress(activity.id, {
          runId: activeRunId,
          eventId,
          elapsedSeconds,
          ...(resourceId ? { resourceId } : {}),
          ...(page !== undefined ? { page } : {}),
          ...(positionMs !== undefined ? { positionMs } : {}),
          action,
        })
      } catch (err) {
        studyTimer.restoreSeconds(elapsedSeconds)
        throw err
      }
    },
    onSuccess: (updated, vars) => {
      // Patch lesson cache directly for 'save' so audio/PDF UI doesn't flash/remount
      queryClient.setQueryData(
        ['lesson', lessonId],
        (prev: typeof lessonQuery.data) =>
          prev
            ? {
                ...prev,
                runId: resolvedRunIdRef.current ?? prev.runId,
                activities: prev.activities.map((a) => (a.id === updated.id ? updated : a)),
              }
            : prev,
      )
      if (vars.action !== 'save') {
        void queryClient.invalidateQueries({ queryKey: ['lesson', lessonId] })
        if (courseId) void queryClient.invalidateQueries({ queryKey: ['outline', courseId] })
        void queryClient.invalidateQueries({ queryKey: ['courses'] })
        void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      }
    },
  })

  const lessonManualMutation = useMutation({
    mutationFn: async (action: 'complete' | 'reopen') => {
      let activeRunId = lessonQuery.data?.runId
      if (!activeRunId && courseId) {
        const run = await learningService.startRun(courseId, {
          kind: 'course',
          targetId: courseId,
        })
        activeRunId = run.id
      }
      return learningService.setLessonProgress(lessonId, {
        runId: activeRunId ?? crypto.randomUUID(),
        action,
      })
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['lesson', lessonId], updated)
      if (courseId) void queryClient.invalidateQueries({ queryKey: ['outline', courseId] })
      void queryClient.invalidateQueries({ queryKey: ['courses'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      pushToast({
        tone: 'success',
        title:
          updated.progress.percent === 100
            ? 'Đã đánh dấu hoàn thành bài học'
            : 'Đã mở lại bài học',
      })
    },
  })

  const moveActivityMutation = useMutation({
    mutationFn: ({ activityId, index }: { activityId: string; index: number }) =>
      learningService.moveItem(courseId!, {
        kind: 'activity',
        itemId: activityId,
        parentId: lessonId,
        index,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['lesson', lessonId] })
      pushToast({ tone: 'success', title: 'Đã đổi thứ tự hoạt động' })
    },
  })

  const createMarkMutation = useMutation({
    mutationFn: (input: MarkInput) => learningService.createMark(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['marks', lessonId] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      pushToast({ tone: 'success', title: 'Đã lưu ghi chú cá nhân' })
    },
  })

  const deleteMarkMutation = useMutation({
    mutationFn: (markId: string) => learningService.deleteMark(markId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['marks', lessonId] })
    },
  })

  const primaryActivity = useMemo(
    () => activities.find((a) => a.id === primaryActivityId) ?? activities[0],
    [activities, primaryActivityId],
  )

  const secondaryActivity = useMemo(
    () => activities.find((a) => a.id === secondaryActivityId) ?? activities[1] ?? activities[0],
    [activities, secondaryActivityId],
  )

  // Drag handler for Split View divider
  const startDragging = () => {
    draggingRef.current = true
    const onMove = (e: MouseEvent) => {
      if (!draggingRef.current || !splitContainerRef.current) return
      const rect = splitContainerRef.current.getBoundingClientRect()
      const pct = Math.round(((e.clientX - rect.left) / rect.width) * 100)
      setSplitPercent(Math.max(28, Math.min(72, pct)))
    }
    const onUp = () => {
      draggingRef.current = false
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      if (prefsQuery.data) {
        savePrefsMutation.mutate({ ...prefsQuery.data, splitPercent })
      }
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const handleToggleSidebarSide = () => {
    if (!prefsQuery.data) return
    const nextSide = prefsQuery.data.sidebar === 'right' ? 'left' : 'right'
    savePrefsMutation.mutate({ ...prefsQuery.data, sidebar: nextSide })
  }

  const handleToggleSplitView = () => {
    setSplitEnabled((prev) => {
      const next = !prev
      if (next && activities.length > 1 && secondaryActivityId === primaryActivityId) {
        const other = activities.find((a) => a.id !== primaryActivityId)
        if (other) {
          setSecondaryActivityId(other.id)
        }
      }
      return next
    })
  }

  const handleJumpToMark = (mark: Mark) => {
    if (mark.activityId) {
      setPrimaryActivityId(mark.activityId)
      if (mark.resourceIndex !== undefined && mark.resourceIndex !== null) {
        setResIndexFor(mark.activityId, mark.resourceIndex)
      }
      const act = activities.find((a) => a.id === mark.activityId)
      const resIdx = mark.resourceIndex ?? 0
      const res = act?.resources[resIdx]
      if (mark.page && act && res) {
        const rKey = getResourceKey(act.id, res, resIdx)
        setPdfPages((prev) => ({ ...prev, [rKey]: mark.page! }))
      }
    }
    setMobilePane('content')
    pushToast({ tone: 'info', title: 'Đã mở vị trí ghi chú' })
  }

  const course = outlineQuery.data?.course
  const owner = isCourseOwner(course, profileQuery.data)
  const canReorder = canReorderCourse(course, profileQuery.data)
  const canDownload = Boolean(owner || course?.permissions.includes('download'))
  const sidebarOnLeft = prefsQuery.data?.sidebar === 'left'
  // Automatically disable horizontal Split View on mobile/tablet (< lg) so panes stay full-width
  const effectiveSplitEnabled = splitEnabled && isDesktop

  const primaryResIndex = getResIndex(primaryActivity?.id)
  const secondaryResIndex = getResIndex(secondaryActivity?.id)
  const currentPrimaryResource = primaryActivity?.resources[primaryResIndex]
  const currentPrimaryResKey =
    primaryActivity && currentPrimaryResource
      ? getResourceKey(primaryActivity.id, currentPrimaryResource, primaryResIndex)
      : undefined
  const currentPdfPage =
    currentPrimaryResource?.kind === 'pdf' && currentPrimaryResKey
      ? (pdfPages[currentPrimaryResKey] ?? 1)
      : undefined

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Focus Shell Topbar */}
      <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-3 lg:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to={courseId ? `/courses/${courseId}` : '/courses'}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            aria-label="Quay lại khóa học"
            title="Quay lại khóa học"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
              <span className="truncate">{course?.title ?? 'Đang tải khóa học...'}</span>
              {course && (
                owner ? (
                  <Badge tone="success" className="py-0 text-[10px]">
                    <Crown className="h-2.5 w-2.5" /> Chủ khóa
                  </Badge>
                ) : (
                  <Badge tone="info" className="py-0 text-[10px]">
                    <Eye className="h-2.5 w-2.5" /> Viewer
                  </Badge>
                )
              )}
            </div>
            <h1
              className="truncate text-sm font-bold text-[var(--text-primary)]"
              title={lessonQuery.data?.title}
            >
              {lessonQuery.data?.title ?? 'Trình học bài'}
            </h1>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {lessonQuery.data && lessonQuery.data.runId === null && courseId && (
            <Button
              size="sm"
              variant="secondary"
              disabled={startRunMutation.isPending}
              onClick={() => startRunMutation.mutate()}
              className="hidden sm:inline-flex"
            >
              <PlayCircle className="h-3.5 w-3.5" />
              Bắt đầu lượt học
            </Button>
          )}

          <Button
            size="sm"
            variant={splitEnabled ? 'primary' : 'outline'}
            onClick={handleToggleSplitView}
            title="Hiển thị 2 tài nguyên song song (VD: Audio trái + Đề PDF phải)"
            className="hidden lg:inline-flex"
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span>Split View</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setSidePanelVisible((v) => !v)}
            title={sidePanelVisible ? 'Thu gọn cột Checklist để mở rộng Đề PDF' : 'Hiện lại cột Checklist & Ghi chú'}
            className="hidden lg:inline-flex"
          >
            {sidePanelVisible ? (
              <PanelRightClose className="h-3.5 w-3.5" />
            ) : (
              <PanelRightOpen className="h-3.5 w-3.5" />
            )}
            <span className="hidden xl:inline">{sidePanelVisible ? 'Ẩn Checklist' : 'Hiện Checklist'}</span>
          </Button>

          <Button
            size="icon"
            variant="outline"
            onClick={handleToggleSidebarSide}
            aria-label="Đổi vị trí bảng mục lục trái hoặc phải"
            title="Đổi vị trí bảng mục lục (Trái / Phải)"
            className="hidden lg:inline-flex"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </Button>

          <div className="hidden sm:block">
            <DevMockToolbar />
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Chuyển giao diện sáng hoặc tối"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Mobile / Tablet 1-Tap Activity & Checklist Strip (replaces horizontal Split View on < lg) */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-2 lg:hidden">
        {activities.length > 1 ? (
          activities.map((act) => {
            const active = mobilePane === 'content' && primaryActivity?.id === act.id
            const shortLabel =
              act.type === 'ACT02'
                ? 'Audio nghe'
                : act.type === 'ACT03'
                  ? 'Tài liệu PDF'
                  : act.type === 'ACT11'
                    ? 'Luyện Speaking'
                    : act.type === 'ACT12'
                      ? 'Luyện Writing'
                      : act.title
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => {
                  // Keep saved resource/track index for each activityId!
                  setPrimaryActivityId(act.id)
                  setMobilePane('content')
                }}
                className={cn(
                  'shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                  active
                    ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)] shadow-xs'
                    : 'bg-[var(--bg-muted)] text-[var(--text-secondary)]',
                )}
              >
                {shortLabel}
              </button>
            )
          })
        ) : (
          <button
            type="button"
            onClick={() => setMobilePane('content')}
            className={cn(
              'flex-1 rounded-full py-1.5 text-xs font-semibold cursor-pointer',
              mobilePane === 'content'
                ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                : 'bg-[var(--bg-muted)] text-[var(--text-secondary)]',
            )}
          >
            Nội dung học
          </button>
        )}
        <button
          type="button"
          onClick={() => setMobilePane('side')}
          className={cn(
            'shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
            mobilePane === 'side'
              ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)] shadow-xs'
              : 'bg-[var(--bg-muted)] text-[var(--text-secondary)]',
          )}
        >
          Checklist & Ghi chú
        </button>
      </div>

      {/* Main Workspace */}
      {lessonQuery.isLoading ? (
        <div className="flex-1 overflow-auto p-6">
          <PageSkeleton cards={2} />
        </div>
      ) : runtimeForbidden ||
        (lessonQuery.isError && isApiError(lessonQuery.error) && lessonQuery.error.status === 403) ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-xl">
            <ForbiddenState
              title="Đã đóng tài nguyên do mất quyền truy cập (403)"
              description={
                runtimeForbidden ??
                (lessonQuery.error instanceof Error
                  ? lessonQuery.error.message
                  : 'Bạn không còn quyền mở bài học này. Mọi luồng phát audio/video đã được dừng.')
              }
              action={
                <Link to="/courses">
                  <Button variant="outline">
                    <ArrowLeft className="h-4 w-4" />
                    Quay về Thư viện khóa học
                  </Button>
                </Link>
              }
            />
          </div>
        </div>
      ) : lessonQuery.isError ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-xl">
            <ErrorState
              message={
                lessonQuery.error instanceof Error
                  ? lessonQuery.error.message
                  : 'Không thể tải nội dung bài học.'
              }
              onRetry={() => void lessonQuery.refetch()}
            />
          </div>
        </div>
      ) : (
        <div
          className={cn(
            'flex min-h-0 flex-1 overflow-hidden',
            sidebarOnLeft ? 'lg:flex-row-reverse' : 'lg:flex-row',
          )}
        >
          {/* Main Resource Pane */}
          <div
            className={cn(
              'min-w-0 flex-1 flex-col overflow-hidden',
              mobilePane === 'content' ? 'flex' : 'hidden lg:flex',
            )}
          >
            {/* Split View Resource Selectors */}
            {effectiveSplitEnabled && activities.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] bg-[var(--bg-muted)]/60 px-4 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[var(--text-secondary)]">Khung trái:</span>
                  <select
                    value={primaryActivity?.id ?? ''}
                    onChange={(e) => {
                      setPrimaryActivityId(e.target.value)
                    }}
                    aria-label="Chọn hoạt động khung trái"
                    className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                  >
                    {activities.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title} ({a.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[var(--text-secondary)]">Khung phải:</span>
                  <select
                    value={secondaryActivity?.id ?? ''}
                    onChange={(e) => {
                      setSecondaryActivityId(e.target.value)
                    }}
                    aria-label="Chọn hoạt động khung phải"
                    className="rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                  >
                    {activities.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title} ({a.type})
                      </option>
                    ))}
                  </select>
                  <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                    {splitPercent}% / {100 - splitPercent}%
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      const prevPrimary = primaryActivityId
                      setPrimaryActivityId(secondaryActivityId)
                      setSecondaryActivityId(prevPrimary)
                    }}
                    title="Hoán đổi khung trái và khung phải"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    Đổi bên
                  </Button>
                </div>
              </div>
            )}

            {/* Single or Split View Body */}
            <div ref={splitContainerRef} className="flex min-h-0 flex-1 overflow-hidden">
              <div
                className="min-w-0 h-full overflow-hidden"
                style={{ width: effectiveSplitEnabled ? `${splitPercent}%` : '100%' }}
              >
                {primaryActivity && (
                  <ResourceViewer
                    activity={primaryActivity}
                    courseId={courseId}
                    runId={lessonQuery.data?.runId}
                    resourceIndex={primaryResIndex}
                    onSelectResourceIndex={(idx) => setResIndexFor(primaryActivity.id, idx)}
                    pdfPages={pdfPages}
                    onChangePdfPage={(key, p, resourceId) => {
                      setPdfPages((prev) => ({ ...prev, [key]: p }))
                      saveProgressMutation.mutate({
                        activity: primaryActivity,
                        action: 'save',
                        page: p,
                        resourceId,
                      })
                    }}
                    onSaveResourceProgress={(payload) => {
                      saveProgressMutation.mutate({
                        activity: primaryActivity,
                        action: 'save',
                        resourceId: payload.resourceId,
                        positionMs: payload.positionMs,
                        page: payload.page,
                      })
                    }}
                    canDownload={canDownload}
                    onForbidden={(msg) => setRuntimeForbidden(msg)}
                    onStartActivity={() => {
                      if (lessonQuery.data?.runId === null && courseId && !startRunMutation.isPending) {
                        startRunMutation.mutate()
                      }
                    }}
                    onCompleteActivity={() =>
                      saveProgressMutation.mutate({
                        activity: primaryActivity,
                        action: primaryActivity.completed ? 'reopen' : 'complete',
                        resourceId: currentPrimaryResource?.resourceId,
                        page: currentPdfPage,
                      })
                    }
                  />
                )}
              </div>

              {effectiveSplitEnabled && secondaryActivity && (
                <>
                  {/* Draggable Resize Handle */}
                  <div
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="Kéo để thay đổi độ rộng Split View"
                    tabIndex={0}
                    onMouseDown={startDragging}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowLeft') setSplitPercent((p) => Math.max(28, p - 4))
                      if (e.key === 'ArrowRight') setSplitPercent((p) => Math.min(72, p + 4))
                    }}
                    className="w-1.5 shrink-0 cursor-col-resize bg-[var(--border-default)] hover:bg-[var(--brand-primary)] transition-colors"
                  />

                  <div
                    className="min-w-0 h-full overflow-hidden"
                    style={{ width: `${100 - splitPercent}%` }}
                  >
                    <ResourceViewer
                      activity={secondaryActivity}
                      courseId={courseId}
                      runId={lessonQuery.data?.runId}
                      resourceIndex={secondaryResIndex}
                      onSelectResourceIndex={(idx) => setResIndexFor(secondaryActivity.id, idx)}
                      pdfPages={pdfPages}
                      onChangePdfPage={(key, p, resourceId) => {
                        setPdfPages((prev) => ({ ...prev, [key]: p }))
                        saveProgressMutation.mutate({
                          activity: secondaryActivity,
                          action: 'save',
                          page: p,
                          resourceId,
                        })
                      }}
                      onSaveResourceProgress={(payload) => {
                        saveProgressMutation.mutate({
                          activity: secondaryActivity,
                          action: 'save',
                          resourceId: payload.resourceId,
                          positionMs: payload.positionMs,
                          page: payload.page,
                        })
                      }}
                      canDownload={canDownload}
                      onForbidden={(msg) => setRuntimeForbidden(msg)}
                      onStartActivity={() => {
                        if (lessonQuery.data?.runId === null && courseId && !startRunMutation.isPending) {
                          startRunMutation.mutate()
                        }
                      }}
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Side Panel (Checklist / Outline / Notes — collapsible on desktop for extra PDF reading room) */}
          <aside
            className={cn(
              'w-full shrink-0 border-[var(--border-default)] lg:w-[320px] xl:w-[348px] overflow-hidden',
              sidebarOnLeft ? 'lg:border-r' : 'lg:border-l',
              mobilePane === 'side'
                ? 'flex flex-col'
                : sidePanelVisible
                  ? 'hidden lg:flex lg:flex-col'
                  : 'hidden',
            )}
          >
            <LessonSidePanel
              lesson={lessonQuery.data!}
              outline={outlineQuery.data}
              marks={marksQuery.data ?? []}
              activeActivityId={primaryActivity?.id ?? ''}
              canReorder={canReorder}
              currentPdfPage={currentPdfPage}
              onSelectActivity={(actId) => {
                setPrimaryActivityId(actId)
                setMobilePane('content')
              }}
              onToggleActivityComplete={(act) =>
                saveProgressMutation.mutate({
                  activity: act,
                  action: act.completed ? 'reopen' : 'complete',
                })
              }
              onToggleLessonManualComplete={() =>
                lessonManualMutation.mutate(
                  lessonQuery.data!.progress.percent === 100 ? 'reopen' : 'complete',
                )
              }
              onMoveActivity={(activityId, index) =>
                moveActivityMutation.mutate({ activityId, index })
              }
              onCreateMark={(input) => createMarkMutation.mutate(input)}
              onDeleteMark={(markId) => deleteMarkMutation.mutate(markId)}
              onJumpToMark={handleJumpToMark}
            />
          </aside>
        </div>
      )}

      <ToastViewport />
    </div>
  )
}

