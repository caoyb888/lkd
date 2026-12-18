import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Search, RefreshCw, SlidersHorizontal } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerBody,
  DrawerFooter,
  DrawerCloseButton,
} from '@/components/ui/drawer'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import Pagination from '@/components/ui/pagination'
import PullToRefresh from '@/components/PullToRefresh'
import LoadMoreSentinel from '@/components/LoadMoreSentinel'
import { usePagedList } from '@/hooks/usePagedList'
import EmptyState from '@/components/EmptyState'
import type { ApproveQueryDTO, ApproveActionDTO } from '@/api/approve'
import type { ArchiveVolumeListVO } from '@/types/vo'
import ApproveSheet, { type ApproveSheetMode } from './ApproveSheet'
import ApproveTabs from './ApproveTabs'
import { useNotifyStore } from '@/stores/notifyStore'

/* ── 常量 ───────────────────────────────────────────────────── */
const PAGE_SIZE = 20

const currentYear = new Date().getFullYear()
const YEAR_OPTIONS = Array.from({ length: currentYear - 2017 }, (_, i) => String(currentYear - i))

/** 提交时间：今天显示时刻，今年显示月日，更早显示完整日期 */
function shortTime(v?: string) {
  if (!v) return '—'
  const s = v.replace('T', ' ')
  const today = new Date()
  const d = new Date(s.replace(' ', 'T'))
  if (Number.isNaN(d.getTime())) return s.slice(0, 16)
  if (d.toDateString() === today.toDateString()) return `今天 ${s.slice(11, 16)}`
  if (d.getFullYear() === today.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日`
  return s.slice(0, 10)
}

/* ── 类型 ───────────────────────────────────────────────────── */
interface ApproveQueueViewProps {
  title: string
  queryKeyPrefix: string
  fetchList: (params: ApproveQueryDTO) => Promise<{
    records: ArchiveVolumeListVO[]
    total: number
    current: number
    size: number
    pages: number
  }>
  doApprove: (data: ApproveActionDTO) => Promise<void>
  passLabel: string
  backLabel: string
  emptyDesc: string
}

/**
 * 归档审批队列（待审核 / 待确认共用）。
 * 卡片和表格只放判断需要的信息：题名、档号、立卷人、提交时间；
 * 「退回 / 通过」放在手指好按的位置，确认在底部弹层完成。
 */
export default function ApproveQueueView({
  title,
  queryKeyPrefix,
  fetchList,
  doApprove,
  passLabel,
  backLabel,
  emptyDesc,
}: ApproveQueueViewProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [query, setQuery] = useState<ApproveQueryDTO>({ current: 1, size: PAGE_SIZE })
  const [filterOpen, setFilterOpen] = useState(false)
  const [sheet, setSheet] = useState<{ vol: ArchiveVolumeListVO; mode: ApproveSheetMode } | null>(null)

  /* ── 数据查询（电脑端分页，手机端滚动加载）─────────────────── */
  const filters = useMemo(() => {
    const { current: _c, size: _s, ...rest } = query
    void _c
    void _s
    return { ...rest, keyword: rest.keyword || undefined }
  }, [query])
  const list = usePagedList({
    queryKey: [queryKeyPrefix, 'list', filters],
    fetchPage: (current, size) => fetchList({ ...filters, current, size }),
    pageSize: PAGE_SIZE,
    getKey: (v) => `${v.recordId}-${v.year}`,
  })
  const { records, isLoading, totalPages } = list

  /* ── 审批 ─────────────────────────────────────────────────── */
  const approveMutation = useMutation({
    mutationFn: doApprove,
    onSuccess: (_d, vars) => {
      toast.success(vars.action === 'PASS' ? `已${passLabel}` : `已${backLabel}`)
      setSheet(null)
      // 审核通过进入待确认；确认/退回影响待审核；首页与徽标数量一起刷新
      queryClient.invalidateQueries({ queryKey: ['approve-review', 'list'] })
      queryClient.invalidateQueries({ queryKey: ['approve-confirm', 'list'] })
      queryClient.invalidateQueries({ queryKey: ['approve', 'history'] })
      queryClient.invalidateQueries({ queryKey: ['volume'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      useNotifyStore.getState().refresh()
    },
  })

  function submitSheet(opinion: string | undefined) {
    if (!sheet) return
    approveMutation.mutate({
      recordId: sheet.vol.recordId,
      year: sheet.vol.year,
      action: sheet.mode === 'pass' ? 'PASS' : 'BACK',
      opinion,
    })
  }

  const open = (vol: ArchiveVolumeListVO, mode: ApproveSheetMode) => setSheet({ vol, mode })
  const goDetail = (vol: ArchiveVolumeListVO) => navigate(`/volume/detail/${vol.recordId}?year=${vol.year}`)

  function handleSearch() {
    setQuery((prev) => ({ ...prev, current: 1 }))
    list.setPage(1)
  }
  function handleReset() {
    setQuery({ current: 1, size: PAGE_SIZE })
  }

  const yearSelect = (
    <Select
      value={query.year ?? '_all'}
      onValueChange={(v) => setQuery((prev) => ({ ...prev, year: v === '_all' ? undefined : v, current: 1 }))}
    >
      <SelectTrigger aria-label="年度">
        <SelectValue placeholder="年度" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="_all">全部年度</SelectItem>
        {YEAR_OPTIONS.map((y) => (
          <SelectItem key={y} value={y}>
            {y} 年
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )

  const keywordInput = (
    <Input
      type="search"
      enterKeyHint="search"
      placeholder="搜索题名、档号、立卷人"
      aria-label="搜索"
      value={query.keyword ?? ''}
      onChange={(e) => setQuery((prev) => ({ ...prev, keyword: e.target.value, current: 1 }))}
      onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
      className="max-md:h-11 max-md:text-[15px]"
    />
  )

  return (
    <div>
      {/* ── 标题 + 队列切换 ───────────────────────────────────── */}
      <div className="mb-3 flex items-baseline gap-2">
        <h1 className="text-xl md:text-2xl font-semibold">{title}</h1>
        {!isLoading && <span className="text-[var(--text-faint)] text-sm num">{list.total} 卷</span>}
      </div>
      <ApproveTabs className="mb-4 -mx-4 px-4 md:mx-0 md:px-0" />

      {/* ── 检索 ─────────────────────────────────────────────── */}
      <div className="mb-4 flex gap-2">
        <div className="flex-1 md:flex-none md:w-[280px]">{keywordInput}</div>
        <div className="hidden md:block w-[130px]">{yearSelect}</div>
        <div className="hidden md:flex gap-2">
          <Button onClick={handleSearch}>
            <Search size={16} />
            检索
          </Button>
          <Button variant="outline" onClick={handleReset}>
            <RefreshCw size={16} />
            重置
          </Button>
        </div>
        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          aria-label="筛选"
          className="md:hidden relative w-11 h-11 flex-shrink-0 flex items-center justify-center rounded-btn border border-[var(--color-border-medium)] bg-[var(--surface)] text-[var(--text)]"
        >
          <SlidersHorizontal size={18} />
          {query.year && <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-primary" />}
        </button>
      </div>

      {/* ── 电脑端表格（手机端不渲染）─────────────────────────── */}
      {!list.isMobile && (
      <div className="overflow-hidden rounded-card border border-[var(--line)] bg-[var(--surface)]">
        {isLoading ? (
          <div className="space-y-3 p-6">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-[var(--surface-2)]" />
            ))}
          </div>
        ) : records.length === 0 ? (
          <div className="py-12">
            <EmptyState description={emptyDesc} />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <tr>
                <TableHead>档号</TableHead>
                <TableHead>案卷题名</TableHead>
                <TableHead>立卷人</TableHead>
                <TableHead>提交时间</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {records.map((vol) => {
                const key = `${vol.recordId}-${vol.year}`
                return (
                  <TableRow key={key} className="cursor-pointer" onClick={() => goDetail(vol)}>
                    <TableCell>
                      <span className="num text-[13px] text-[var(--text-dim)] whitespace-nowrap">{vol.archiveNo}</span>
                    </TableCell>
                    <TableCell>
                      <span className="font-medium max-w-[420px] truncate block" title={vol.volumeTitle}>
                        {vol.volumeTitle}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{vol.compiler || '—'}</TableCell>
                    <TableCell className="whitespace-nowrap text-[var(--text-dim)]">{shortTime(vol.updatedAt)}</TableCell>
                    <TableCell className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <Button variant="outline" size="sm" className="mr-2" onClick={() => open(vol, 'back')}>
                        {backLabel}
                      </Button>
                      <Button size="sm" onClick={() => open(vol, 'pass')}>
                        {passLabel}
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
        {totalPages > 1 && (
          <div className="border-t border-[var(--line)] px-5 py-3">
            <Pagination current={list.page} total={totalPages} onChange={list.setPage} />
          </div>
        )}
      </div>
      )}

      {/* ── 手机端卡片 ───────────────────────────────────────── */}
      {list.isMobile && (
        <PullToRefresh onRefresh={list.refresh} className="md:hidden">
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-[148px] animate-pulse rounded-card bg-[var(--surface-2)]" />
              ))}
            </div>
          ) : records.length === 0 ? (
            <EmptyState description={emptyDesc} />
          ) : (
            <div className="space-y-3">
              {records.map((vol) => (
                <div key={`${vol.recordId}-${vol.year}`} className="rounded-card border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => goDetail(vol)}
                    className="w-full text-left px-4 pt-3.5 pb-3 active:bg-[var(--surface-2)]"
                  >
                    <div className="text-[15px] font-medium leading-snug text-[var(--text)] line-clamp-2">{vol.volumeTitle}</div>
                    <div className="mt-1.5 num text-[13px] text-[var(--text-faint)] truncate">{vol.archiveNo}</div>
                    <div className="mt-1 text-[13px] text-[var(--text-faint)] truncate">
                      {vol.compiler || '—'} · {shortTime(vol.updatedAt)}提交
                    </div>
                  </button>
                  <div className="grid grid-cols-2 gap-2 px-4 pb-3.5">
                    <Button variant="outline" className="h-11" disabled={approveMutation.isPending} onClick={() => open(vol, 'back')}>
                      {backLabel}
                    </Button>
                    <Button className="h-11" disabled={approveMutation.isPending} onClick={() => open(vol, 'pass')}>
                      {passLabel}
                    </Button>
                  </div>
                </div>
              ))}
              <LoadMoreSentinel hasMore={list.hasMore} loading={list.loadingMore} onLoadMore={list.loadMore} />
            </div>
          )}
        </PullToRefresh>
      )}

      {/* ── 手机端筛选 ───────────────────────────────────────── */}
      <Drawer open={filterOpen} onOpenChange={setFilterOpen}>
        <DrawerContent className="max-md:top-auto">
          <DrawerHeader>
            <DrawerTitle>筛选</DrawerTitle>
            <DrawerCloseButton />
          </DrawerHeader>
          <DrawerBody>
            <label className="mb-1.5 block text-sm font-medium text-[var(--text)]">年度</label>
            {yearSelect}
          </DrawerBody>
          <DrawerFooter className="max-md:flex-row">
            <Button variant="outline" className="max-md:flex-1 h-11" onClick={handleReset}>
              重置
            </Button>
            <Button
              className="max-md:flex-1 h-11"
              onClick={() => {
                handleSearch()
                setFilterOpen(false)
              }}
            >
              查看结果
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      <ApproveSheet
        target={sheet?.vol ?? null}
        mode={sheet?.mode ?? 'pass'}
        passLabel={passLabel}
        backLabel={backLabel}
        loading={approveMutation.isPending}
        onClose={() => setSheet(null)}
        onSubmit={submitSheet}
      />
    </div>
  )
}
