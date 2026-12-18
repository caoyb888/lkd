import { useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ArrowLeft,
  Edit,
  Send,
  BookOpen,
  Printer,
  Trash2,
  MoreHorizontal,
  ChevronRight,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'
import StatusTag from '@/components/StatusTag'
import EmptyState from '@/components/EmptyState'
import BottomActionBar from '@/components/BottomActionBar'
import { VolumeApi } from '@/api/volume'
import { FileApi } from '@/api/file'
import { ApproveApi } from '@/api/approve'
import { useAuthStore } from '@/stores/authStore'
import { useDictStore } from '@/stores/dictStore'
import { useNotifyStore } from '@/stores/notifyStore'
import ApproveSheet, { type ApproveSheetMode } from '@/views/approve/components/ApproveSheet'
import type { ArchiveVolumeDetailVO, ApproveLogVO } from '@/types/vo'
import { cn } from '@/lib/utils'

/* ── 常量 ───────────────────────────────────────────────────── */
const STEPS = ['草稿', '待审核', '待确认', '已归档']

const ACTION_LABEL: Record<string, string> = { PASS: '通过', REJECT: '驳回', BACK: '退回' }

const BIZ_TYPE: Record<number, string> = {
  1: '归档审核',
  2: '归档确认',
  3: '借阅审批',
  4: '销毁审批',
}

const FILE_PREVIEW = 6

function statusValue(d: ArchiveVolumeDetailVO) {
  if (d.destroyFlag === 1) return 11
  if (d.pendingDestroy === 1) return 10
  return d.status
}

const fmtTime = (v?: string) => (v ? v.slice(0, 16).replace('T', ' ') : '—')

/* ── 归档进度：细线 + 文字，不抢标题的注意力 ───────────────── */
function Progress({ active }: { active: number }) {
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label="归档进度">
      {STEPS.map((s, i) => (
        <li key={s} aria-current={i === active ? 'step' : undefined}>
          <div className={cn('h-1 rounded-full', i <= active ? 'bg-primary' : 'bg-[var(--surface-2)]')} />
          <div
            className={cn(
              'mt-1.5 text-[12px]',
              i === active ? 'text-primary font-medium' : i < active ? 'text-[var(--text-dim)]' : 'text-[var(--text-faint)]'
            )}
          >
            {s}
          </div>
        </li>
      ))}
    </ol>
  )
}

/* ── 信息分组 ───────────────────────────────────────────────── */
function Section({ title, extra, children }: { title: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-card border border-[var(--line)] bg-[var(--surface)]">
      <div className="flex items-center justify-between px-4 md:px-5 pt-4 pb-1">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {extra}
      </div>
      <div className="px-4 md:px-5 pb-4 pt-2">{children}</div>
    </section>
  )
}

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  const empty = children === null || children === undefined || children === ''
  return (
    <div className={cn('min-w-0', wide && 'col-span-2')}>
      <dt className="text-[12px] text-[var(--text-faint)]">{label}</dt>
      <dd className="mt-0.5 text-sm text-[var(--text)] break-words">{empty ? '—' : children}</dd>
    </div>
  )
}

/* ── 审批记录 ───────────────────────────────────────────────── */
function ApprovalLogs({ logs, loading }: { logs: ApproveLogVO[]; loading: boolean }) {
  if (loading) return <Skeleton className="h-20" />
  if (logs.length === 0) return <p className="text-sm text-[var(--text-faint)]">暂无审批记录</p>
  return (
    <ol className="relative space-y-4 before:absolute before:left-[5px] before:top-2 before:bottom-2 before:w-px before:bg-[var(--line)]">
      {logs.map((log) => (
        <li key={log.logId} className="relative pl-6">
          <span
            className={cn(
              'absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full border-2 border-[var(--surface)]',
              log.action === 'PASS' ? 'bg-emerald-600' : log.action === 'REJECT' ? 'bg-red-700' : 'bg-amber-500'
            )}
          />
          <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <span className="font-medium text-[var(--text)]">
              {BIZ_TYPE[log.businessType] ?? log.businessTypeLabel ?? '审批'} · {log.actionName || ACTION_LABEL[log.action] || log.action}
            </span>
            <span className="text-[var(--text-faint)] text-[13px]">{log.approverName}</span>
          </div>
          {log.opinion && <p className="mt-1 text-sm text-[var(--text-dim)] leading-relaxed">{log.opinion}</p>}
          <p className="mt-0.5 text-[12px] text-[var(--text-faint)] num">{fmtTime(log.createdAt)}</p>
        </li>
      ))}
    </ol>
  )
}

/* ── 页面组件 ───────────────────────────────────────────────── */
export default function VolumeDetailView() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const authStore = useAuthStore()
  const dictStore = useDictStore()

  const recordId = Number(id)
  const year = searchParams.get('year') ?? ''
  const [sheetMode, setSheetMode] = useState<ApproveSheetMode | null>(null)

  /* ── 数据查询 ─────────────────────────────────────────────── */
  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ['volume', 'detail', recordId, year],
    queryFn: () => VolumeApi.detail(recordId, year),
    enabled: !!recordId && !!year,
  })
  const { data: logs, isLoading: logLoading } = useQuery({
    queryKey: ['volume', 'logs', recordId],
    queryFn: () => VolumeApi.approveLogs(recordId),
    enabled: !!recordId,
  })
  const { data: files, isLoading: filesLoading } = useQuery({
    queryKey: ['file', 'byVolume', detail?.archiveNo, detail?.year],
    queryFn: () => FileApi.listByVolume(detail!.archiveNo, detail!.year),
    enabled: !!detail?.archiveNo,
  })

  // 审批弹层的目标用稳定引用，避免后台刷新详情时清空正在填写的意见
  const sheetTarget = useMemo(
    () => (detail ? { archiveNo: detail.archiveNo, volumeTitle: detail.volumeTitle } : null),
    [detail?.archiveNo, detail?.volumeTitle] // eslint-disable-line react-hooks/exhaustive-deps
  )

  /* ── 权限计算 ─────────────────────────────────────────────── */
  const isAdmin = authStore.isAdmin
  const isLeader = authStore.isLeader
  const userId = authStore.userInfo?.userId
  const isCompilerOrAdmin = isAdmin || (detail?.compilerId != null && detail.compilerId === userId)
  const live = !!detail && detail.destroyFlag !== 1 && detail.pendingDestroy !== 1

  const showEdit = live && detail?.status === 0 && isCompilerOrAdmin
  const showSubmit = showEdit
  const showBorrow =
    live &&
    detail?.status === 3 &&
    detail.inStock === 1 &&
    (detail.borrowedCopies ?? 0) < (detail.copies ?? 1) &&
    !isAdmin &&
    !isLeader
  const showPrint = (detail?.status ?? 0) >= 1
  const showDestroy = live && detail?.status === 3 && isAdmin
  /* 审批：待审核 / 待确认的案卷，管理员可在详情页直接处理 */
  const approveKind = live && isAdmin && (detail?.status === 1 || detail?.status === 2) ? detail.status : null
  const passLabel = approveKind === 1 ? '审核通过' : '确认归档'
  const backLabel = approveKind === 1 ? '退回修改' : '退回审核'

  /* ── 操作 ─────────────────────────────────────────────────── */
  const submitMutation = useMutation({
    mutationFn: () => VolumeApi.submit(recordId, year),
    onSuccess: () => {
      toast.success('已提交审核')
      queryClient.invalidateQueries({ queryKey: ['volume'] })
    },
  })

  const approveMutation = useMutation({
    mutationFn: (p: { mode: ApproveSheetMode; opinion?: string }) => {
      const dto = { recordId, year, action: p.mode === 'pass' ? ('PASS' as const) : ('BACK' as const), opinion: p.opinion }
      return approveKind === 1 ? ApproveApi.review(dto) : ApproveApi.confirm(dto)
    },
    onSuccess: (_d, p) => {
      toast.success(p.mode === 'pass' ? `已${passLabel}` : `已${backLabel}`)
      setSheetMode(null)
      queryClient.invalidateQueries({ queryKey: ['volume'] })
      queryClient.invalidateQueries({ queryKey: ['approve-review', 'list'] })
      queryClient.invalidateQueries({ queryKey: ['approve-confirm', 'list'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      useNotifyStore.getState().refresh()
    },
  })

  function handleSubmit() {
    if (!window.confirm('提交审核后，案卷将进入待审核状态，不可再编辑，确认提交？')) return
    submitMutation.mutate()
  }

  const goBack = () => (window.history.length > 1 ? navigate(-1) : navigate('/volume/list'))
  const goEdit = () => navigate(`/volume/edit/${recordId}?year=${year}`)
  const goBorrow = () => detail && navigate(`/borrow/apply/${encodeURIComponent(detail.archiveNo)}`)
  const goFiles = () => navigate(`/file/list/${recordId}?year=${year}`)
  const goPrint = () => navigate(`/print/preview/${recordId}?year=${year}`)
  const goDestroy = () => navigate(`/destroy/apply?recordId=${recordId}&year=${year}`)

  const dictLabel = (code: string, value?: string | null) =>
    value ? dictStore.getLabel(code, value) || value : undefined

  /* ── 加载 / 空 ────────────────────────────────────────────── */
  if (detailLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28" />
        <Skeleton className="h-48" />
        <Skeleton className="h-32" />
      </div>
    )
  }
  if (!detail) {
    return <EmptyState description="未找到该案卷，请返回列表重新选择" />
  }

  const sv = statusValue(detail)
  const categoryPath = [
    detail.categoryL1Label || dictLabel('category_l1', detail.categoryL1),
    dictLabel('category_l2', detail.categoryL2),
    dictLabel('category_l3', detail.categoryL3),
  ]
    .filter(Boolean)
    .join(' / ')

  /* 主操作（手机底栏 & 电脑页头共用的判断） */
  const primaryActions = (
    <>
      {approveKind && (
        <>
          <Button variant="outline" className="max-md:flex-1 max-md:h-11" onClick={() => setSheetMode('back')}>
            {backLabel}
          </Button>
          <Button className="max-md:flex-1 max-md:h-11" onClick={() => setSheetMode('pass')}>
            {passLabel}
          </Button>
        </>
      )}
      {showEdit && (
        <Button variant="outline" className="max-md:flex-1 max-md:h-11" onClick={goEdit}>
          <Edit size={16} className="mr-1.5" />
          编辑
        </Button>
      )}
      {showSubmit && (
        <Button className="max-md:flex-1 max-md:h-11" loading={submitMutation.isPending} onClick={handleSubmit}>
          <Send size={16} className="mr-1.5" />
          提交审核
        </Button>
      )}
      {showBorrow && (
        <Button className="max-md:flex-1 max-md:h-11" onClick={goBorrow}>
          <BookOpen size={16} className="mr-1.5" />
          申请借阅
        </Button>
      )}
    </>
  )
  const hasPrimary = !!approveKind || showEdit || showBorrow
  const moreItems = [
    showPrint && { key: 'print', label: '打印', icon: Printer, onClick: goPrint },
    { key: 'files', label: '管理卷内文件', icon: ChevronRight, onClick: goFiles },
    showDestroy && { key: 'destroy', label: '申请销毁', icon: Trash2, onClick: goDestroy, danger: true },
  ].filter(Boolean) as { key: string; label: string; icon: typeof Printer; onClick: () => void; danger?: boolean }[]

  const renderMore = (items: typeof moreItems) => (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" aria-label="更多操作" className="max-md:h-11 max-md:w-11 px-0 w-10 flex-shrink-0">
          <MoreHorizontal size={18} />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-44 p-1" align="end">
        {items.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={m.onClick}
            className={cn(
              'w-full flex items-center gap-2 px-3 h-10 rounded-btn text-sm text-left',
              m.danger ? 'text-red-700 hover:bg-red-50' : 'text-[var(--text)] hover:bg-[var(--surface-2)]'
            )}
          >
            <m.icon size={16} />
            {m.label}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  )

  return (
    <div className={cn(hasPrimary && 'max-md:pb-20')}>
      {/* ── 页头：档号 / 题名 / 状态 ─────────────────────────── */}
      <button
        type="button"
        onClick={goBack}
        className="mb-3 -ml-1 inline-flex items-center gap-1 h-8 px-1 rounded-btn text-sm text-[var(--text-faint)] hover:text-[var(--text)]"
      >
        <ArrowLeft size={16} />
        返回
      </button>

      <div className="mb-4 rounded-card border border-[var(--line)] bg-[var(--surface)] p-4 md:p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <div className="num text-[13px] text-[var(--text-faint)] break-all">{detail.archiveNo}</div>
            <h1 className="mt-1 text-lg md:text-xl font-semibold leading-snug">{detail.volumeTitle}</h1>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <StatusTag type="archive" value={sv} />
              {detail.status === 3 && <StatusTag type="stock" value={detail.inStock} />}
            </div>
          </div>
          <div className="hidden md:flex items-center gap-2 flex-shrink-0">
            {primaryActions}
            {showPrint && (
              <Button variant="outline" onClick={goPrint}>
                <Printer size={16} className="mr-1.5" />
                打印
              </Button>
            )}
            {renderMore(moreItems.filter((m) => m.key !== 'print'))}
          </div>
        </div>
        {sv < 10 && (
          <div className="mt-5">
            <Progress active={Math.min(detail.status, 3)} />
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4 min-w-0">
          {/* 基本信息 */}
          <Section title="基本信息">
            <dl className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-4">
              <Field label="分类" wide>{categoryPath}</Field>
              <Field label="年度">{detail.year} 年</Field>
              <Field label="保管期限">{detail.retentionPeriodLabel || detail.retentionPeriod}</Field>
              <Field label="密级">{detail.securityLevelLabel || detail.securityLevel}</Field>
              <Field label="编制单位">{detail.compileUnit}</Field>
              <Field label="件数 / 页数">
                {detail.copies ?? '—'} 件 · {detail.totalPages ? `${detail.totalPages} 页` : '— 页'}
              </Field>
              {detail.status === 3 && (
                <Field label="在库份数">
                  <span className="num">
                    {(detail.copies ?? 1) - (detail.borrowedCopies ?? 0)} / {detail.copies ?? 1}
                  </span>
                </Field>
              )}
              <Field label="全宗号">{dictLabel('fonds_no', detail.fondsNo)}</Field>
              <Field label="案卷号">
                <span className="num">{detail.volumeNo}</span>
              </Field>
              {detail.deviceCode && <Field label="设备代号">{dictLabel('equipment_code', detail.deviceCode)}</Field>}
            </dl>
          </Section>

          {/* 卷内文件 */}
          <Section
            title={`卷内文件${files ? ` ${files.length}` : ''}`}
            extra={
              <button type="button" onClick={goFiles} className="inline-flex items-center gap-0.5 text-sm text-primary hover:underline">
                {files && files.length > FILE_PREVIEW ? '查看全部' : '管理'}
                <ChevronRight size={16} />
              </button>
            }
          >
            {filesLoading ? (
              <Skeleton className="h-24" />
            ) : !files?.length ? (
              <p className="text-sm text-[var(--text-faint)]">还没有卷内文件</p>
            ) : (
              <ul className="divide-y divide-[var(--line-soft)] -my-1">
                {files.slice(0, FILE_PREVIEW).map((f) => (
                  <li key={f.recordId} className="flex items-baseline gap-3 py-2.5">
                    <span className="w-6 flex-shrink-0 text-[12px] text-[var(--text-faint)] num">{f.seqNo}</span>
                    <span className="flex-1 min-w-0 text-sm text-[var(--text)] truncate">{f.fileTitle}</span>
                    {f.pages > 0 && <span className="flex-shrink-0 text-[12px] text-[var(--text-faint)] num">{f.pages} 页</span>}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {(detail.remark || detail.notes) && (
            <Section title="备考">
              {detail.remark && <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-dim)]">{detail.remark}</p>}
              {detail.notes && (
                <p className={cn('whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-dim)]', detail.remark && 'mt-3')}>{detail.notes}</p>
              )}
            </Section>
          )}
        </div>

        <div className="space-y-4">
          {/* 流程 */}
          <Section title="流程">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
              <Field label="立卷人">{detail.compiler}</Field>
              <Field label="立卷日期">{detail.compileDate}</Field>
              <Field label="审核人">{detail.reviewer}</Field>
              <Field label="归档日期">{detail.archiveDate}</Field>
              <Field label="最后更新" wide>
                <span className="num">{fmtTime(detail.updatedAt)}</span>
              </Field>
            </dl>
          </Section>

          <Section title="审批记录">
            <ApprovalLogs logs={logs ?? []} loading={logLoading} />
          </Section>
        </div>
      </div>

      {/* ── 手机底部操作栏：只有主操作时才出现 ─────────────────── */}
      {hasPrimary ? (
        <BottomActionBar className="md:hidden">
          <div className="flex items-center gap-2">
            {primaryActions}
            {renderMore(moreItems)}
          </div>
        </BottomActionBar>
      ) : (
        <div className="md:hidden mt-4 flex gap-2">
          {moreItems.map((m) => (
            <Button key={m.key} variant="outline" className={cn('flex-1 h-11', m.danger && 'text-red-700')} onClick={m.onClick}>
              {m.label}
            </Button>
          ))}
        </div>
      )}

      <ApproveSheet
        target={sheetMode ? sheetTarget : null}
        mode={sheetMode ?? 'pass'}
        passLabel={passLabel}
        backLabel={backLabel}
        loading={approveMutation.isPending}
        onClose={() => setSheetMode(null)}
        onSubmit={(opinion) => sheetMode && approveMutation.mutate({ mode: sheetMode, opinion })}
      />
    </div>
  )
}
