import { useState, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  createColumnHelper,
} from '@tanstack/react-table'
import {
  Search,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  MoreHorizontal,
  Upload,
  X,
} from 'lucide-react'

import ViewModeToggle from '@/components/ViewModeToggle'
import { useViewMode } from '@/hooks/useViewMode'
import PullToRefresh from '@/components/PullToRefresh'
import LoadMoreSentinel from '@/components/LoadMoreSentinel'
import { usePagedList } from '@/hooks/usePagedList'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerBody,
  DrawerFooter,
  DrawerCloseButton,
} from '@/components/ui/drawer'
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/components/ui/popover'
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table'
import Pagination from '@/components/ui/pagination'
import EmptyState from '@/components/EmptyState'
import StatusTag from '@/components/StatusTag'
import { VolumeApi, type VolumeQueryDTO } from '@/api/volume'
import { useAuthStore } from '@/stores/authStore'
import { useDictStore } from '@/stores/dictStore'
import type { ArchiveVolumeListVO } from '@/types/vo'
import VolumeQuickView from './components/VolumeQuickView'

/* ── 常量 ───────────────────────────────────────────────────── */
const PAGE_SIZE = 20

const STATUS_OPTIONS = [
  { label: '草稿', value: '0' },
  { label: '待审核', value: '1' },
  { label: '待确认', value: '2' },
  { label: '已归档', value: '3' },
]

const STOCK_OPTIONS = [
  { label: '在库', value: '1' },
  { label: '借出', value: '0' },
]

/* ── 年度选项（2018 - 当前年）────────────────────────────────── */
const currentYear = new Date().getFullYear()
const YEAR_OPTIONS = Array.from({ length: currentYear - 2017 }, (_, i) =>
  String(currentYear - i)
)

/* ── 案卷状态值（含销毁待审批）────────────────────────────────── */
function archiveStatusValue(row: ArchiveVolumeListVO): number {
  if (row.pendingDestroy === 1) return 10
  return row.status
}

const columnHelper = createColumnHelper<ArchiveVolumeListVO>()

/* ── 页面组件 ───────────────────────────────────────────────── */
export default function VolumeListView() {
  const navigate = useNavigate()
  const authStore = useAuthStore()
  const dictStore = useDictStore()
  const isAdmin = authStore.isAdmin

  const [searchParams] = useSearchParams()
  const urlKeyword = searchParams.get('keyword') ?? ''
  const [query, setQuery] = useState<VolumeQueryDTO>(() => ({
    current: 1,
    size: PAGE_SIZE,
    keyword: urlKeyword || undefined,
  }))
  // 顶栏全局搜索在本页再次提交时，地址栏关键词变了 → 同步到检索条件
  const [prevUrlKeyword, setPrevUrlKeyword] = useState(urlKeyword)
  if (urlKeyword !== prevUrlKeyword) {
    setPrevUrlKeyword(urlKeyword)
    setQuery((prev) => ({ ...prev, keyword: urlKeyword || undefined, current: 1 }))
  }
  /* 电脑端速览抽屉 */
  const [preview, setPreview] = useState<ArchiveVolumeListVO | null>(null)
  const [filterOpen, setFilterOpen] = useState(false)
  /* 视图模式（列表 / 卡片），记住用户上次的选择 */
  const [viewMode, setViewMode] = useViewMode('lkda_volume_view')

  /* ── 字典数据 ─────────────────────────────────────────────── */
  const categoryL1Options = dictStore.getItems('category_l1')
  const categoryL2Options = dictStore.getItems('category_l2')

  /* ── 数据查询 ─────────────────────────────────────────────── */
  // 筛选条件（不含页码）；页码由 usePagedList 管理，筛选变化时回到第 1 页
  const filters = useMemo(() => {
    const { current: _c, size: _s, ...rest } = query
    void _c
    void _s
    return { ...rest, keyword: rest.keyword || undefined }
  }, [query])
  const list = usePagedList({
    queryKey: ['volume', 'page', filters],
    fetchPage: (current, size) => VolumeApi.page({ ...filters, current, size }),
    pageSize: PAGE_SIZE,
    getKey: (v) => `${v.recordId}-${v.year}`,
  })
  const { records, isLoading, totalPages } = list
  const currentPage = list.page

  /* ── 表格 ─────────────────────────────────────────────────── */

  const columns = useMemo(
    () => [
      columnHelper.accessor('archiveNo', {
        header: '档号',
        cell: (info) => (
          <span className="num text-[13px] text-[var(--text-dim)] whitespace-nowrap">{info.getValue()}</span>
        ),
      }),
      columnHelper.accessor('volumeTitle', {
        header: '案卷题名',
        cell: (info) => (
          <span className="font-medium text-[var(--text)] max-w-[360px] truncate block" title={info.getValue()}>
            {info.getValue()}
          </span>
        ),
      }),
      columnHelper.accessor('year', {
        header: '年度',
        cell: (info) => <span className="num whitespace-nowrap">{info.getValue()}</span>,
      }),
      columnHelper.accessor('categoryL1Label', {
        header: '一级类目',
        cell: (info) => <span className="whitespace-nowrap">{info.getValue() || '—'}</span>,
      }),
      columnHelper.accessor('retentionPeriodLabel', {
        header: '保管期限',
        cell: (info) => <span className="whitespace-nowrap">{info.getValue() || '—'}</span>,
      }),
      columnHelper.accessor('securityLevelLabel', {
        header: '密级',
        cell: (info) => (
          <span className="whitespace-nowrap">{info.getValue() || info.row.original.securityLevel || '—'}</span>
        ),
      }),
      columnHelper.accessor('status', {
        header: '状态',
        cell: (info) => {
          const vol = info.row.original
          return (
            <span className="inline-flex gap-1.5 whitespace-nowrap">
              <StatusTag type="archive" value={archiveStatusValue(vol)} />
              {vol.status === 3 && vol.inStock === 0 && <StatusTag type="stock" value={0} />}
            </span>
          )
        },
      }),
    ],
    []
  )

  const table = useReactTable({
    data: records,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  /* ── 事件处理 ─────────────────────────────────────────────── */
  function handleSearch() {
    setQuery((prev) => ({ ...prev, current: 1 }))
    list.setPage(1)
  }

  function handleReset() {
    setQuery({
      current: 1,
      size: PAGE_SIZE,
    })
  }

  function goDetail(vol: ArchiveVolumeListVO) {
    navigate(`/volume/detail/${vol.recordId}?year=${vol.year}`)
  }

  function goNew() {
    navigate('/volume/edit')
  }

  function goImport() {
    navigate('/volume/import')
  }

  /* ── 已选筛选条件（手机端以可移除的标签展示）────────────────── */
  const activeChips: { key: string; label: string; clear: () => void }[] = []
  if (query.year) activeChips.push({ key: 'year', label: `${query.year} 年`, clear: () => setQuery((p) => ({ ...p, year: undefined, current: 1 })) })
  if (query.categoryL1)
    activeChips.push({
      key: 'l1',
      label: categoryL1Options.find((o) => o.itemValue === query.categoryL1)?.itemLabel ?? query.categoryL1,
      clear: () => setQuery((p) => ({ ...p, categoryL1: undefined, categoryL2: undefined, current: 1 })),
    })
  if (query.categoryL2)
    activeChips.push({
      key: 'l2',
      label: categoryL2Options.find((o) => o.itemValue === query.categoryL2)?.itemLabel ?? query.categoryL2,
      clear: () => setQuery((p) => ({ ...p, categoryL2: undefined, current: 1 })),
    })
  if (query.status !== undefined)
    activeChips.push({
      key: 'status',
      label: STATUS_OPTIONS.find((o) => o.value === String(query.status))?.label ?? String(query.status),
      clear: () => setQuery((p) => ({ ...p, status: undefined, current: 1 })),
    })
  if (query.inStock !== undefined)
    activeChips.push({
      key: 'stock',
      label: STOCK_OPTIONS.find((o) => o.value === String(query.inStock))?.label ?? String(query.inStock),
      clear: () => setQuery((p) => ({ ...p, inStock: undefined, current: 1 })),
    })

  /* ── 筛选表单渲染（复用于电脑端和手机端 Drawer）────────────── */
  const filterForm = (
    <div className="space-y-4 md:flex md:flex-wrap md:items-center md:gap-2 md:space-y-0">
      <div className="md:w-[120px]">
        <label className="mb-1.5 block text-sm font-medium text-slate-body md:hidden">年度</label>
        <Select
          value={query.year ?? '_all'}
          onValueChange={(v) =>
            setQuery((prev) => ({ ...prev, year: v === '_all' ? undefined : v, current: 1 }))
          }
        >
          <SelectTrigger>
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
      </div>

      <div className="md:w-[140px]">
        <label className="mb-1.5 block text-sm font-medium text-slate-body md:hidden">一级类目</label>
        <Select
          value={query.categoryL1 ?? '_all'}
          onValueChange={(v) =>
            setQuery((prev) => ({
              ...prev,
              categoryL1: v === '_all' ? undefined : v,
              categoryL2: undefined,
              current: 1,
            }))
          }
        >
          <SelectTrigger>
            <SelectValue placeholder="一级类目" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="_all">全部类目</SelectItem>
            {categoryL1Options.map((item) => (
              <SelectItem key={item.itemValue} value={item.itemValue}>
                {item.itemLabel}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="md:w-[140px]">
        <label className="mb-1.5 block text-sm font-medium text-slate-body md:hidden">二级类目</label>
        <Select
          value={query.categoryL2 ?? '_all'}
          onValueChange={(v) =>
            setQuery((prev) => ({ ...prev, categoryL2: v === '_all' ? undefined : v, current: 1 }))
          }
          disabled={!query.categoryL1}
        >
          <SelectTrigger>
            <SelectValue placeholder="二级类目" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="_all">全部类目</SelectItem>
            {categoryL2Options.map((item) => (
              <SelectItem key={item.itemValue} value={item.itemValue}>
                {item.itemLabel}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="md:w-[120px]">
        <label className="mb-1.5 block text-sm font-medium text-slate-body md:hidden">归档状态</label>
        <Select
          value={query.status?.toString() ?? '_all'}
          onValueChange={(v) =>
            setQuery((prev) => ({
              ...prev,
              status: v === '_all' ? undefined : Number(v),
              current: 1,
            }))
          }
        >
          <SelectTrigger>
            <SelectValue placeholder="归档状态" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="_all">全部状态</SelectItem>
            {STATUS_OPTIONS.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="md:w-[105px]">
        <label className="mb-1.5 block text-sm font-medium text-slate-body md:hidden">在库状态</label>
        <Select
          value={query.inStock?.toString() ?? '_all'}
          onValueChange={(v) =>
            setQuery((prev) => ({
              ...prev,
              inStock: v === '_all' ? undefined : Number(v),
              current: 1,
            }))
          }
        >
          <SelectTrigger>
            <SelectValue placeholder="在库状态" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="_all">全部</SelectItem>
            {STOCK_OPTIONS.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="hidden md:block md:w-[200px]">
        <Input
          placeholder="题名 / 档号 / 主题词"
          value={query.keyword ?? ''}
          onChange={(e) =>
            setQuery((prev) => ({ ...prev, keyword: e.target.value, current: 1 }))
          }
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
        />
      </div>
    </div>
  )

  return (
    <div>
      {/* ── 标题行：手机端「档案库」+ 筛选 / 新建；电脑端标题 + 操作 ─────── */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <h1 className="text-xl md:text-2xl font-semibold">
          <span className="md:hidden">档案库</span>
          <span className="hidden md:inline">案卷目录</span>
        </h1>
        <div className="flex items-center gap-1 md:hidden">
          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            aria-label="筛选"
            className="relative w-11 h-11 flex items-center justify-center rounded-btn text-[var(--text)] hover:bg-[var(--surface-2)]"
          >
            <SlidersHorizontal size={20} />
            {activeChips.length > 0 && <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-primary" />}
          </button>
          {isAdmin && (
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="更多"
                  className="w-11 h-11 flex items-center justify-center rounded-btn text-[var(--text)] hover:bg-[var(--surface-2)]"
                >
                  <MoreHorizontal size={20} />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-40 p-1">
                <Button variant="ghost" size="sm" className="w-full justify-start" onClick={goImport}>
                  <Upload size={14} className="mr-2" />
                  批量导入
                </Button>
              </PopoverContent>
            </Popover>
          )}
          <button
            type="button"
            onClick={goNew}
            aria-label="新建案卷"
            className="w-11 h-11 flex items-center justify-center rounded-btn bg-primary text-white hover:bg-primary-hover"
          >
            <Plus size={20} />
          </button>
        </div>
        <div className="hidden md:flex items-center gap-2">
          {isAdmin && (
            <Button variant="outline" onClick={goImport}>
              <Upload size={16} />
              批量导入
            </Button>
          )}
          <Button onClick={goNew}>
            <Plus size={16} />
            新建案卷
          </Button>
          {/* 视图切换：列表 / 卡片（分段控件，状态会被记住）*/}
          <ViewModeToggle value={viewMode} onChange={setViewMode} className="ml-1" />
        </div>
      </div>

      {/* ── 电脑端检索区（紧凑单行）────────────────────────────── */}
      <div className="mb-4 hidden rounded-card border border-[var(--line)] bg-[var(--surface)] px-4 py-3 md:block">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex-1 min-w-0">{filterForm}</div>
          <div className="flex shrink-0 gap-2">
            <Button onClick={handleSearch}>
              <Search size={16} />
              检索
            </Button>
            <Button variant="outline" onClick={handleReset}>
              <RefreshCw size={16} />
              重置
            </Button>
          </div>
        </div>
      </div>

      {/* ── 手机端检索栏 + 已选条件 ─────────────────────────────── */}
      <div className="md:hidden mb-3 space-y-2">
        <label className="flex items-center gap-2 h-11 px-3 rounded-btn border border-[var(--color-border-medium)] bg-[var(--surface)] text-[var(--text-faint)] focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            enterKeyHint="search"
            placeholder="搜索题名、档号、主题词"
            aria-label="搜索案卷"
            value={query.keyword ?? ''}
            onChange={(e) => setQuery((prev) => ({ ...prev, keyword: e.target.value, current: 1 }))}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            className="flex-1 min-w-0 bg-transparent text-[15px] text-[var(--text)] placeholder:text-[var(--text-faint)] outline-none"
          />
        </label>
        {activeChips.length > 0 && (
          <div className="flex gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4">
            {activeChips.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={c.clear}
                className="flex-shrink-0 inline-flex items-center gap-1 h-8 pl-3 pr-2 rounded-tag bg-primary-soft text-primary text-[13px]"
                aria-label={`移除条件：${c.label}`}
              >
                {c.label}
                <X size={14} />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── 内容区 ─────────────────────────────────────────────── */}
      <div className="md:overflow-hidden md:rounded-card md:border md:border-[var(--line)] md:bg-[var(--surface)]">
        {/* 统计栏 */}
        <div className="flex items-center justify-between md:border-b md:border-[var(--line)] px-1 pb-2 md:px-5 md:py-3">
          <span className="text-[13px] text-[var(--text-faint)]">
            共 <span className="text-[var(--text)] font-medium num">{list.total}</span> 卷
          </span>
        </div>

        {/* 电脑端表格视图 */}
        {(viewMode === 'table') && (
          <div className="hidden md:block overflow-auto">
            {isLoading ? (
              <div className="space-y-3 p-8">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-10 animate-pulse rounded bg-[var(--surface-2)]" />
                ))}
              </div>
            ) : records.length === 0 ? (
              <div className="py-12">
                <EmptyState description="暂无案卷数据，试试调整检索条件" />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((h) => (
                        <TableHead key={h.id}>
                          {h.isPlaceholder
                            ? null
                            : flexRender(h.column.columnDef.header, h.getContext())}
                        </TableHead>
                      ))}
                    </tr>
                  ))}
                </TableHeader>
                <TableBody>
                  {table.getRowModel().rows.map((row) => (
                    <TableRow
                      key={row.id}
                      data-quickview-row
                      data-state={preview && preview.recordId === row.original.recordId && preview.year === row.original.year ? 'selected' : undefined}
                      className="cursor-pointer data-[state=selected]:shadow-[inset_3px_0_0_rgb(var(--brand-rgb))]"
                      onClick={() => setPreview(row.original)}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        )}

        {/* 电脑端卡片视图 */}
        {(viewMode === 'card') && (
          <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 p-4">
            {isLoading
              ? Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-32 animate-pulse rounded-card bg-[var(--surface-2)]" />
                ))
              : records.length === 0
                ? <EmptyState description="暂无案卷数据，试试调整检索条件" />
                : records.map((vol) => (
                    <button
                      type="button"
                      key={`${vol.recordId}-${vol.year}`}
                      data-quickview-row
                      className="text-left rounded-card border border-[var(--line)] bg-[var(--surface)] p-4 hover:border-[var(--color-border-medium)] transition-colors"
                      onClick={() => setPreview(vol)}
                    >
                      <div className="num text-[12px] text-[var(--text-faint)] break-all">{vol.archiveNo}</div>
                      <div className="mt-1 text-[15px] font-medium text-[var(--text)] line-clamp-2 min-h-[2.75rem]">{vol.volumeTitle}</div>
                      <div className="mt-3 flex items-center justify-between gap-2 text-[13px] text-[var(--text-faint)]">
                        <span className="truncate">
                          {vol.year} · {vol.retentionPeriodLabel || vol.retentionPeriod || '—'}
                        </span>
                        <span className="inline-flex gap-1.5">
                          <StatusTag type="archive" value={archiveStatusValue(vol)} />
                          {vol.status === 3 && vol.inStock === 0 && <StatusTag type="stock" value={0} />}
                        </span>
                      </div>
                    </button>
                  ))}
          </div>
        )}

        {/* 手机端卡片列表（始终卡片）：下拉刷新，滚动到底自动加载 */}
        {list.isMobile && (
          <PullToRefresh onRefresh={list.refresh}>
            {isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-[88px] animate-pulse rounded-card bg-[var(--surface-2)]" />
                ))}
              </div>
            ) : records.length === 0 ? (
              <EmptyState description="暂无案卷数据，试试调整检索条件" />
            ) : (
              <div className="space-y-2">
                {records.map((vol) => (
                  <button
                    type="button"
                    key={`${vol.recordId}-${vol.year}`}
                    className="w-full text-left rounded-card border border-[var(--line)] bg-[var(--surface)] px-4 py-3.5 active:bg-[var(--surface-2)] transition-colors"
                    onClick={() => goDetail(vol)}
                  >
                    <div className="text-[15px] font-medium leading-snug text-[var(--text)] line-clamp-2">{vol.volumeTitle}</div>
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <span className="num text-[13px] text-[var(--text-faint)] truncate">{vol.archiveNo}</span>
                      <span className="inline-flex gap-1.5 flex-shrink-0">
                        <StatusTag type="archive" value={archiveStatusValue(vol)} />
                        {vol.status === 3 && vol.inStock === 0 && <StatusTag type="stock" value={0} />}
                      </span>
                    </div>
                  </button>
                ))}
                <LoadMoreSentinel hasMore={list.hasMore} loading={list.loadingMore} onLoadMore={list.loadMore} />
              </div>
            )}
          </PullToRefresh>
        )}

        {/* 分页 */}
        {!list.isMobile && totalPages > 1 && (
          <div className="border-t border-[var(--line)] px-5 py-3">
            <Pagination
              current={currentPage}
              total={totalPages}
              onChange={list.setPage}
            />
          </div>
        )}
      </div>

      <VolumeQuickView
        volume={preview}
        statusValue={preview ? archiveStatusValue(preview) : undefined}
        onClose={() => setPreview(null)}
      />

      {/* ── 手机端筛选 Drawer ──────────────────────────────────── */}
      <Drawer open={filterOpen} onOpenChange={setFilterOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>筛选条件</DrawerTitle>
            <DrawerCloseButton />
          </DrawerHeader>
          <DrawerBody>{filterForm}</DrawerBody>
          <DrawerFooter>
            <Button variant="outline" onClick={handleReset}>
              <RefreshCw size={16} className="mr-1.5" />
              重置
            </Button>
            <Button
              onClick={() => {
                handleSearch()
                setFilterOpen(false)
              }}
            >
              <Search size={16} className="mr-1.5" />
              检索
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  )
}
