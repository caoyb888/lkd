import { useState, useMemo, useEffect, useRef } from 'react'
import { useParams, useSearchParams, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { Plus, Loader2, Folder, Lock, ArrowLeft } from 'lucide-react'

import PageHeader from '@/components/PageHeader'
import ViewModeToggle from '@/components/ViewModeToggle'
import Pagination from '@/components/ui/pagination'
import { useViewMode } from '@/hooks/useViewMode'
import { useMobile } from '@/hooks/useMobile'
import LoadMoreSentinel from '@/components/LoadMoreSentinel'
import { Button } from '@/components/ui/button'
import { Table, TableHeader, TableBody, TableHead } from '@/components/ui/table'
import StatusTag from '@/components/StatusTag'
import EmptyState from '@/components/EmptyState'
import FileEditDrawer from '@/components/file/FileEditDrawer'
import FileDetailDrawer from '@/components/file/FileDetailDrawer'
import { SortableTableRow, SortableCard, FileCard } from '@/components/file/FileSortableItems'
import { VolumeApi } from '@/api/volume'
import { FileApi, type FileSortDTO } from '@/api/file'
import { useAuthStore } from '@/stores/authStore'
import type { ArchiveFileListVO } from '@/types/vo'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 20
/** 手机端每次多显示的条数（滚动到底自动追加） */
const MOBILE_STEP = 30
/** 手机端上移/下移连续点击时，最后一次点击后多久保存 */
const SORT_SAVE_DELAY = 600
const EMPTY_TEXT = '暂无卷内文件，点击「新建文件」开始录入'

/* ── 页面组件 ───────────────────────────────────────────────── */
export default function FileListView() {
  // volumeId 路由参数是案卷 recordId（主键），年度通过 ?year= 传入
  const { volumeId } = useParams<{ volumeId: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const authStore = useAuthStore()

  const vid = Number(volumeId)
  const yearFromQuery = searchParams.get('year') ?? undefined

  const [editOpen, setEditOpen] = useState(false)
  const [editingFile, setEditingFile] = useState<ArchiveFileListVO | null>(null)
  const [detailTarget, setDetailTarget] = useState<ArchiveFileListVO | null>(null)
  const [viewMode, setViewMode] = useViewMode('lkda_file_view')
  const isMobile = useMobile()

  /* ── 案卷详情 ─────────────────────────────────────────────── */
  const { data: volume, isLoading: volLoading } = useQuery({
    queryKey: ['volume', 'detail-for-file', vid, yearFromQuery],
    queryFn: async () => {
      if (yearFromQuery) return VolumeApi.detail(vid, yearFromQuery)
      const pageRes = await VolumeApi.page({ current: 1, size: 1, keyword: String(vid) })
      const found = pageRes.records[0]
      return found ? VolumeApi.detail(vid, found.year) : null
    },
    enabled: !!vid,
  })

  const isDraft = volume?.status === 0
  const canEdit =
    isDraft &&
    (authStore.isAdmin ||
      (volume?.compilerId != null && volume.compilerId === authStore.userInfo?.userId))

  /* ── 文件列表 ─────────────────────────────────────────────── */
  const listKey = ['file', 'list', volume?.archiveNo, volume?.year]
  const { data: files, isLoading: filesLoading } = useQuery({
    queryKey: listKey,
    queryFn: () => FileApi.listByVolume(volume!.archiveNo, volume!.year),
    enabled: !!volume?.archiveNo && !!volume?.year,
  })
  const fileList = useMemo(() => files ?? [], [files])

  /* ── 前端分页（listByVolume 一次返回全量，页内切片展示）────── */
  const [page, setPage] = useState(1)
  useEffect(() => setPage(1), [volume?.archiveNo, volume?.year])
  const totalPages = Math.max(1, Math.ceil(fileList.length / PAGE_SIZE))
  const pagedFiles = useMemo(
    () => fileList.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [fileList, page]
  )
  // 删除后当前页可能越界
  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const refreshList = () => queryClient.invalidateQueries({ queryKey: ['file', 'list'] })

  /* ── 拖拽排序 ─────────────────────────────────────────────── */
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const sortMutation = useMutation({
    mutationFn: (items: FileSortDTO[]) => FileApi.batchSort(items),
    onSuccess: () => toast.success('排序已保存'),
    onError: () => toast.error('排序保存失败，已恢复原顺序'),
    onSettled: () => {
      // 保存期间又有新的移动在排队时，不要用服务端旧顺序覆盖界面
      if (!saveTimer.current) refreshList()
    },
  })

  /*
   * 排序先更新界面，再延迟保存：连续点"上移/下移"只发一次请求，
   * 避免多个请求乱序到达导致最终顺序错误。拖拽直接保存（delay=0）。
   */
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
  }, [])

  /**
   * 把 recordId 对应的文件移到 toIndex（或相对移动 delta）。
   * 以缓存里的最新顺序为准，而不是本次渲染时的 fileList：
   * 连续快速点击时第二次点击可能早于重新渲染，用旧列表计算会覆盖掉第一次的移动。
   */
  function applyOrder(recordId: number, target: { toIndex: number } | { delta: number }, delay: number) {
    if (!canEdit) return
    const current = queryClient.getQueryData<ArchiveFileListVO[]>(listKey) ?? fileList
    const oldIndex = current.findIndex((f) => f.recordId === recordId)
    if (oldIndex === -1) return
    const newIndex = 'toIndex' in target ? target.toIndex : oldIndex + target.delta
    if (newIndex === oldIndex || newIndex < 0 || newIndex >= current.length) return
    const reordered = arrayMove(current, oldIndex, newIndex).map((f, i) => ({
      ...f,
      seqNo: i + 1,
    }))
    queryClient.cancelQueries({ queryKey: listKey })
    queryClient.setQueryData(listKey, reordered)

    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null
      const latest = queryClient.getQueryData<ArchiveFileListVO[]>(listKey) ?? reordered
      sortMutation.mutate(
        latest.map((f) => ({ recordId: f.recordId, year: f.year, seqNo: f.seqNo }))
      )
    }, delay)
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    // 按 recordId 在全量列表中定位，翻页后下标同样正确
    const newIndex = fileList.findIndex((f) => f.recordId === over.id)
    if (newIndex === -1) return
    applyOrder(Number(active.id), { toIndex: newIndex }, 0)
  }

  function moveBy(file: ArchiveFileListVO, delta: number) {
    applyOrder(file.recordId, { delta }, SORT_SAVE_DELAY)
  }

  /* ── 手机端：不分页，滚动到底追加显示 ───────────────────────── */
  const [mobileCount, setMobileCount] = useState(MOBILE_STEP)
  const mobileFiles = useMemo(() => fileList.slice(0, mobileCount), [fileList, mobileCount])

  /* ── 增删改 ───────────────────────────────────────────────── */
  const deleteMutation = useMutation({
    mutationFn: (f: ArchiveFileListVO) => FileApi.delete(f.recordId, f.year),
    onSuccess: () => {
      toast.success('已删除')
      refreshList()
    },
  })

  function openCreate() {
    setEditingFile(null)
    setEditOpen(true)
  }

  function openEdit(file: ArchiveFileListVO) {
    setEditingFile(file)
    setEditOpen(true)
  }

  function handleDelete(file: ArchiveFileListVO) {
    if (!window.confirm(`确认删除文件「${file.fileTitle}」？此操作不可撤销。`)) return
    deleteMutation.mutate(file)
  }

  const itemProps = {
    canEdit,
    onView: setDetailTarget,
    onEdit: openEdit,
    onDelete: handleDelete,
  }

  /* ── 加载态 ───────────────────────────────────────────────── */
  const backButton = (
    <div className="mb-3">
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-1 text-sm font-medium text-primary transition-colors hover:text-primary-dark"
      >
        <ArrowLeft size={16} />
        返回
      </button>
    </div>
  )

  if (volLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <Loader2 className="animate-spin text-primary" size={32} />
        <p className="mt-3 text-sm text-slate-body">加载案卷数据中…</p>
      </div>
    )
  }

  if (!volume) {
    return (
      <div>
        {backButton}
        <PageHeader title="卷内文件目录" />
        <EmptyState description="未找到关联案卷，请返回列表重新选择" />
      </div>
    )
  }

  const skeleton = (n: number, cls: string) =>
    Array.from({ length: n }).map((_, i) => (
      <div key={i} className={cn('animate-pulse bg-[var(--color-bg-soft)]', cls)} />
    ))

  return (
    <div className="pb-24 md:pb-6">
      {backButton}
      <PageHeader title="卷内文件目录" />

      {/* ── 关联案卷横幅 ─────────────────────────────────────── */}
      <div className="mb-4 flex items-center gap-3 rounded-card border border-[var(--color-border-light)] bg-[var(--color-bg-main)] p-4 shadow-card">
        <Folder size={24} className="shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <div className="font-mono text-xs font-semibold text-primary-dark">{volume.archiveNo}</div>
          <div className="truncate text-sm font-medium text-slate-title">{volume.volumeTitle}</div>
        </div>
        <StatusTag type="archive" value={volume.status} />
        {!canEdit && (
          <span className="hidden items-center gap-1 rounded-tag bg-[var(--color-bg-soft)] px-2 py-0.5 text-xs text-slate-body sm:inline-flex">
            <Lock size={10} />
            只读
          </span>
        )}
      </div>

      {/* ── 工具栏 ─────────────────────────────────────────────── */}
      <div className="mb-4 flex items-center justify-between">
        <div className="text-sm text-slate-body">
          共 <strong className="text-slate-title">{fileList.length}</strong> 份文件
          {sortMutation.isPending && (
            <span className="ml-2 inline-flex items-center gap-1 text-xs text-primary">
              <Loader2 size={12} className="animate-spin" />
              保存排序…
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <ViewModeToggle value={viewMode} onChange={setViewMode} className="hidden md:inline-flex" />
          {canEdit && (
            <Button onClick={openCreate}>
              <Plus size={16} />
              新建文件
            </Button>
          )}
        </div>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={pagedFiles.map((f) => f.recordId)} strategy={verticalListSortingStrategy}>
          {/* ── 电脑端表格 ─────────────────────────────────────── */}
          <div
            className={cn(
              'overflow-auto rounded-card border border-[var(--color-border-light)] bg-[var(--color-bg-main)] shadow-card',
              viewMode === 'table' ? 'hidden md:block' : 'hidden'
            )}
          >
            {filesLoading ? (
              <div className="space-y-3 p-8">{skeleton(5, 'h-10 rounded')}</div>
            ) : fileList.length === 0 ? (
              <div className="py-12">
                <EmptyState description={EMPTY_TEXT} />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <tr className="bg-[var(--color-bg-lighter)]">
                    {canEdit && <TableHead className="w-11 px-2 text-center"> </TableHead>}
                    <TableHead className="text-center">顺序号</TableHead>
                    <TableHead>文件编号</TableHead>
                    <TableHead>文件标题</TableHead>
                    <TableHead>责任者</TableHead>
                    <TableHead className="text-center">页数</TableHead>
                    <TableHead className="text-center">密级</TableHead>
                    <TableHead>主题词</TableHead>
                    <TableHead className="text-center">归档日期</TableHead>
                    <TableHead>操作</TableHead>
                  </tr>
                </TableHeader>
                <TableBody>
                  {pagedFiles.map((file) => (
                    <SortableTableRow key={file.recordId} file={file} {...itemProps} />
                  ))}
                </TableBody>
              </Table>
            )}
          </div>

          {/* ── 电脑端卡片视图 ─────────────────────────────────── */}
          {viewMode === 'card' && (
            <div className="hidden gap-3 md:grid md:grid-cols-2 lg:grid-cols-3">
              {filesLoading ? (
                skeleton(6, 'h-40 rounded-card')
              ) : fileList.length === 0 ? (
                <div className="col-span-full">
                  <EmptyState description={EMPTY_TEXT} />
                </div>
              ) : (
                pagedFiles.map((file) => (
                  <SortableCard key={file.recordId} file={file} {...itemProps} />
                ))
              )}
            </div>
          )}

          {totalPages > 1 && (
            <div className="hidden md:block">
              <Pagination current={page} total={totalPages} onChange={setPage} />
            </div>
          )}
        </SortableContext>
      </DndContext>

      {/* ── 手机端卡片列表：上移/下移排序，滚动加载 ─────────────── */}
      {isMobile && (
        <div className="grid grid-cols-1 gap-3">
          {filesLoading ? (
            skeleton(4, 'h-40 rounded-card')
          ) : fileList.length === 0 ? (
            <EmptyState description={EMPTY_TEXT} />
          ) : (
            <>
              {mobileFiles.map((file, i) => (
                <FileCard
                  key={file.recordId}
                  file={file}
                  {...itemProps}
                  moveButtons
                  onMoveUp={i > 0 ? () => moveBy(file, -1) : undefined}
                  onMoveDown={i < fileList.length - 1 ? () => moveBy(file, 1) : undefined}
                />
              ))}
              <LoadMoreSentinel
                hasMore={mobileCount < fileList.length}
                onLoadMore={() => setMobileCount((c) => c + MOBILE_STEP)}
                endText={fileList.length > MOBILE_STEP ? '已显示全部文件' : null}
              />
            </>
          )}
        </div>
      )}

      <FileEditDrawer
        open={editOpen}
        onOpenChange={setEditOpen}
        volume={{ archiveNo: volume.archiveNo, volumeNo: volume.volumeNo, year: volume.year }}
        file={editingFile}
        nextSeqNo={fileList.length + 1}
        onSaved={refreshList}
      />

      <FileDetailDrawer
        open={!!detailTarget}
        onOpenChange={(v) => !v && setDetailTarget(null)}
        target={detailTarget}
      />
    </div>
  )
}
