import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, FilePlus2, Search, Upload } from 'lucide-react'

import { DashboardApi } from '@/api/dashboard'
import { useAuthStore } from '@/stores/authStore'
import { useNotifyStore } from '@/stores/notifyStore'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import type { DashboardOverviewVO } from '@/types/vo'

interface TodoRow {
  key: string
  title: string
  desc: string
  path: string
  /** undefined = 不显示数量，只是入口 */
  count?: number
  tone?: 'pending' | 'danger'
}

const fmt = (n: number | undefined) => (n ?? 0).toLocaleString('zh-CN')

function statusCount(data: DashboardOverviewVO | undefined, status: number) {
  return data?.statusDistribution.find((s) => s.status === status)?.count ?? 0
}

/* ── 待办行：整行可点，数量徽标在右侧 ───────────────────────── */
function TodoItem({ row, onGo }: { row: TodoRow; onGo: (p: string) => void }) {
  const has = (row.count ?? 0) > 0
  return (
    <button
      type="button"
      onClick={() => onGo(row.path)}
      className="w-full flex items-center gap-3 px-4 min-h-[64px] py-3 text-left hover:bg-[#F9FAFB] active:bg-[var(--surface-2)] transition-colors"
    >
      <div className="flex-1 min-w-0">
        <div className="text-[15px] font-medium text-[var(--text)]">{row.title}</div>
        <div className="text-[13px] text-[var(--text-faint)] mt-0.5 truncate">{row.desc}</div>
      </div>
      {row.count !== undefined && (
        <span
          className={cn(
            'min-w-[28px] h-6 px-2 rounded-tag text-[13px] font-semibold num inline-flex items-center justify-center',
            !has && 'bg-[var(--surface-2)] text-[var(--text-faint)]',
            has && row.tone === 'danger' && 'bg-red-50 text-red-800',
            has && row.tone !== 'danger' && 'bg-amber-50 text-amber-800'
          )}
        >
          {row.count}
        </span>
      )}
      <ChevronRight size={18} className="text-[var(--text-faint)] flex-shrink-0" />
    </button>
  )
}

export default function DashboardView() {
  const navigate = useNavigate()
  const { userInfo, isAdmin, isLeader } = useAuthStore()
  const notify = useNotifyStore()
  const refreshNotify = useNotifyStore((s) => s.refresh)

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard', 'overview'],
    queryFn: DashboardApi.overview,
  })

  useEffect(() => {
    refreshNotify()
  }, [refreshNotify])

  const role = userInfo?.role
  const isArchiveAdmin = role === 'archive_admin' || isLeader
  const pendingReview = statusCount(data, 1)
  const pendingConfirm = statusCount(data, 2)
  const pendingBorrow = Math.max(0, (data?.pendingApproveCount ?? 0) - pendingReview - pendingConfirm)

  /* 待办：按角色组合，数量来自后端统计，没有数量的只做入口 */
  const todos: TodoRow[] = []
  if (isArchiveAdmin) {
    todos.push(
      { key: 'review', title: '归档待审核', desc: '立卷人提交的案卷，核对后通过或退回', path: '/approve/review', count: pendingReview, tone: 'pending' },
      { key: 'confirm', title: '归档待确认', desc: '审核通过的案卷，确认后正式归档', path: '/approve/confirm', count: pendingConfirm, tone: 'pending' },
      { key: 'borrow', title: '借阅待审批', desc: '借阅申请，批准后档案出库', path: '/borrow/approve', count: pendingBorrow, tone: 'pending' }
    )
  }
  if (isLeader) {
    todos.push({ key: 'destroy', title: '销毁审批', desc: '到期档案的销毁申请', path: '/destroy/approve' })
  }
  todos.push(
    { key: 'drafts', title: '我的待归档', desc: '草稿与被退回的案卷，补全后提交审核', path: '/volume/drafts' },
    {
      key: 'myborrow',
      title: '我的借阅',
      desc:
        notify.overdueCount > 0
          ? `有 ${notify.overdueCount} 份已逾期，请尽快归还`
          : notify.myPendingBorrow > 0
            ? `${notify.myPendingBorrow} 份申请等待审批`
            : '借阅进度与归还',
      path: '/borrow/my',
      count: notify.overdueCount > 0 ? notify.overdueCount : notify.myPendingBorrow,
      tone: notify.overdueCount > 0 ? 'danger' : 'pending',
    }
  )
  const todoTotal = todos.reduce((s, t) => s + (t.count ?? 0), 0)

  const stats = [
    { label: '馆藏案卷', value: data?.totalVolumeCount },
    { label: '已归档', value: data?.archivedCount },
    { label: '借阅中', value: data?.currentBorrowedCount },
    ...(isAdmin ? [{ label: '待处理审批', value: data?.pendingApproveCount }] : []),
  ]

  const trend = data?.yearTrend ?? []
  const trendMax = Math.max(1, ...trend.map((t) => t.count))
  const dist = data?.statusDistribution ?? []
  const distTotal = Math.max(1, dist.reduce((s, d) => s + d.count, 0))

  const outlineBtn =
    'h-9 px-3 rounded-btn border border-[var(--color-border-medium)] bg-[var(--surface)] text-sm text-[var(--text)] hover:bg-[var(--surface-2)] inline-flex items-center gap-1.5'

  return (
    <div className="space-y-4 md:space-y-6">
      {/* 标题 */}
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-semibold">
            待办
            {todoTotal > 0 && <span className="ml-2 text-primary num">{todoTotal}</span>}
          </h1>
          <p className="text-[13px] text-[var(--text-faint)] mt-1">
            {userInfo?.nickname ? `${userInfo.nickname}，` : ''}
            {new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })}
          </p>
        </div>
        <div className="hidden md:flex gap-2">
          <button type="button" onClick={() => navigate('/volume/list')} className={outlineBtn}>
            <Search size={16} />
            档案检索
          </button>
          {role === 'archive_admin' && (
            <button type="button" onClick={() => navigate('/volume/import')} className={outlineBtn}>
              <Upload size={16} />
              Excel 导入
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/volume/edit')}
            className="h-9 px-3 rounded-btn bg-primary text-white text-sm hover:bg-primary-hover inline-flex items-center gap-1.5"
          >
            <FilePlus2 size={16} />
            新建案卷
          </button>
        </div>
      </div>

      {/* 统计条：手机 2×2 / 3 列，电脑一行 */}
      <div
        className={cn(
          'grid rounded-card border border-[var(--line)] bg-[var(--surface)] overflow-hidden gap-px bg-[var(--line)]',
          stats.length === 4 ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-3'
        )}
      >
        {stats.map((s) => (
          <div key={s.label} className="bg-[var(--surface)] px-4 py-3.5 md:px-5 md:py-4">
            <div className="text-[12px] md:text-[13px] text-[var(--text-faint)]">{s.label}</div>
            {isLoading ? (
              <Skeleton className="h-7 w-16 mt-1.5" />
            ) : (
              <div className="text-xl md:text-[26px] font-semibold text-[var(--text)] num mt-0.5">{fmt(s.value)}</div>
            )}
          </div>
        ))}
      </div>

      <div className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* 待办列表 */}
        <section className="rounded-card border border-[var(--line)] bg-[var(--surface)] overflow-hidden self-start">
          <h2 className="px-4 pt-4 pb-2 text-[15px] font-semibold">需要处理</h2>
          <div className="divide-y divide-[var(--line-soft)]">
            {todos.map((row) => (
              <TodoItem key={row.key} row={row} onGo={navigate} />
            ))}
          </div>
        </section>

        <div className="space-y-4 md:space-y-6">
          {/* 案卷状态分布 */}
          <section className="rounded-card border border-[var(--line)] bg-[var(--surface)] p-4 md:p-5">
            <h2 className="text-[15px] font-semibold">案卷状态</h2>
            {isLoading ? (
              <Skeleton className="h-24 mt-3" />
            ) : (
              <ul className="mt-3 space-y-3">
                {dist.map((d) => (
                  <li key={d.status}>
                    <div className="flex justify-between text-[13px]">
                      <span className="text-[var(--text-dim)]">{d.statusName}</span>
                      <span className="text-[var(--text)] font-medium num">{fmt(d.count)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
                      <div
                        className={cn('h-full rounded-full', d.status === 3 ? 'bg-primary' : 'bg-primary/40')}
                        style={{ width: `${(d.count / distTotal) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 近五年归档 */}
          <section className="hidden md:block rounded-card border border-[var(--line)] bg-[var(--surface)] p-5">
            <h2 className="text-[15px] font-semibold">近五年归档</h2>
            <p className="text-[12px] text-[var(--text-faint)] mt-0.5">按年度统计已正式归档的案卷数</p>
            {isLoading ? (
              <Skeleton className="h-32 mt-4" />
            ) : (
              <div
                className="mt-4 h-36 flex items-end gap-3"
                role="img"
                aria-label={trend.map((t) => `${t.year}年 ${t.count} 卷`).join('，')}
              >
                {trend.map((t) => (
                  <div key={t.year} className="flex-1 h-full flex flex-col items-center justify-end gap-1.5">
                    <div className="flex-1 w-full flex flex-col items-center justify-end gap-1">
                      <span className="text-[12px] text-[var(--text)] font-medium num">{t.count}</span>
                      <div
                        className="w-full max-w-[36px] rounded-t-[4px] bg-primary"
                        style={{ height: `${Math.max(2, (t.count / trendMax) * 80)}%` }}
                      />
                    </div>
                    <span className="text-[12px] text-[var(--text-faint)] num">{t.year}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
