import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { FilePen, FolderOpen, Plus, Send, Trash2 } from 'lucide-react'

import PageHeader from '@/components/PageHeader'
import EmptyState from '@/components/EmptyState'
import Pagination from '@/components/ui/pagination'
import PullToRefresh from '@/components/PullToRefresh'
import LoadMoreSentinel from '@/components/LoadMoreSentinel'
import { usePagedList } from '@/hooks/usePagedList'
import { Button } from '@/components/ui/button'
import { VolumeApi } from '@/api/volume'
import type { ArchiveVolumeListVO } from '@/types/vo'

const PAGE_SIZE = 20

/** 待归档：当前用户的案卷草稿（继续编辑、录入卷内文件、提交审核、删除） */
export default function VolumeDraftListView() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const list = usePagedList({
    queryKey: ['volume', 'drafts'],
    fetchPage: (current, size) => VolumeApi.draftPage({ current, size }),
    pageSize: PAGE_SIZE,
    getKey: (v) => `${v.recordId}-${v.year}`,
  })
  const { records, total, isLoading, page, setPage, totalPages } = list

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['volume'] })
  }

  const submitMutation = useMutation({
    mutationFn: (v: ArchiveVolumeListVO) => VolumeApi.submit(v.recordId, v.year),
    onSuccess: () => {
      toast.success('已提交审核')
      refresh()
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (v: ArchiveVolumeListVO) => VolumeApi.delete(v.recordId, v.year),
    onSuccess: () => {
      toast.success('草稿已删除')
      // 删掉本页最后一条时回到上一页
      if (records.length === 1 && page > 1) setPage(page - 1)
      refresh()
    },
  })

  const goEdit = (v: ArchiveVolumeListVO) =>
    navigate(`/volume/edit/${v.recordId}?year=${encodeURIComponent(v.year)}`)
  const goFiles = (v: ArchiveVolumeListVO) =>
    navigate(`/file/list/${v.recordId}?year=${encodeURIComponent(v.year)}`)

  function handleSubmit(v: ArchiveVolumeListVO) {
    if (!window.confirm(`确认提交「${v.volumeTitle}」进入归档审核？提交后不能再编辑。`)) return
    submitMutation.mutate(v)
  }

  function handleDelete(v: ArchiveVolumeListVO) {
    if (!window.confirm(`确认删除草稿「${v.volumeTitle}」？此操作不可撤销。`)) return
    deleteMutation.mutate(v)
  }

  const busyId = (submitMutation.isPending && submitMutation.variables?.recordId) ||
    (deleteMutation.isPending && deleteMutation.variables?.recordId)

  return (
    <PullToRefresh onRefresh={list.refresh} enabled={list.isMobile} className="pb-24 md:pb-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <PageHeader title="待归档" className="mb-0" />
        <Button onClick={() => navigate('/volume/edit')}>
          <Plus size={16} />
          新建案卷
        </Button>
      </div>
      <p className="mb-4 text-sm text-slate-body">
        共 <strong className="text-slate-title">{total}</strong> 卷草稿，录入完卷内文件后提交审核
      </p>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-40 animate-pulse rounded-card bg-[var(--color-bg-soft)]" />
          ))}
        </div>
      ) : records.length === 0 ? (
        <EmptyState description="暂无草稿，点击「新建案卷」开始著录" />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {records.map((v) => (
            <div
              key={`${v.recordId}-${v.year}`}
              className="flex flex-col rounded-card border border-[var(--color-border-light)] bg-[var(--color-bg-main)] p-4 shadow-card"
            >
              <button type="button" onClick={() => goEdit(v)} className="min-w-0 text-left">
                <div className="font-mono text-xs font-semibold text-primary-dark">{v.archiveNo}</div>
                <div className="mt-1 line-clamp-2 text-sm font-semibold text-slate-title">
                  {v.volumeTitle}
                </div>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-body">
                  <span>{v.year} 年</span>
                  {v.categoryL1Label && <span>{v.categoryL1Label}</span>}
                  {v.securityLevelLabel && <span>{v.securityLevelLabel}</span>}
                  {v.updatedAt && <span>更新于 {String(v.updatedAt).slice(0, 16).replace('T', ' ')}</span>}
                </div>
              </button>

              <div className="mt-3 grid grid-cols-4 gap-1.5 border-t border-[var(--color-border-light)] pt-3">
                <Button variant="outline" size="sm" className="px-1 text-xs" onClick={() => goEdit(v)}>
                  <FilePen size={13} />
                  编辑
                </Button>
                <Button variant="outline" size="sm" className="px-1 text-xs" onClick={() => goFiles(v)}>
                  <FolderOpen size={13} />
                  文件
                </Button>
                <Button
                  size="sm"
                  className="px-1 text-xs"
                  disabled={!!busyId}
                  loading={submitMutation.isPending && busyId === v.recordId}
                  onClick={() => handleSubmit(v)}
                >
                  <Send size={13} />
                  提交
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="border-red-500/30 px-1 text-xs text-red-400 hover:bg-red-500/15"
                  disabled={!!busyId}
                  loading={deleteMutation.isPending && busyId === v.recordId}
                  onClick={() => handleDelete(v)}
                >
                  <Trash2 size={13} />
                  删除
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {list.isMobile ? (
        records.length > 0 && (
          <LoadMoreSentinel hasMore={list.hasMore} loading={list.loadingMore} onLoadMore={list.loadMore} />
        )
      ) : (
        totalPages > 1 && <Pagination current={page} total={totalPages} onChange={setPage} />
      )}
    </PullToRefresh>
  )
}
