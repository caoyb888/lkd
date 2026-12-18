import { useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { DashboardApi } from '@/api/dashboard'
import { useAuthStore } from '@/stores/authStore'
import { cn } from '@/lib/utils'

/**
 * 审批队列切换（待审核 / 待确认 / 借阅审批），数量来自首页统计接口（与首页共用缓存）。
 * 只对档案管理员和公司领导显示。
 */
export default function ApproveTabs({ className }: { className?: string }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const role = useAuthStore((s) => s.userInfo?.role)
  const canSee = role === 'archive_admin' || role === 'company_leader'

  const { data } = useQuery({
    queryKey: ['dashboard', 'overview'],
    queryFn: DashboardApi.overview,
    enabled: canSee,
  })
  if (!canSee) return null

  const count = (s: number) => data?.statusDistribution.find((d) => d.status === s)?.count
  const review = count(1)
  const confirm = count(2)
  const borrow =
    data && review !== undefined && confirm !== undefined
      ? Math.max(0, data.pendingApproveCount - review - confirm)
      : undefined

  const tabs = [
    { path: '/approve/review', label: '待审核', n: review },
    { path: '/approve/confirm', label: '待确认', n: confirm },
    { path: '/borrow/approve', label: '借阅审批', n: borrow },
  ]

  return (
    <div role="tablist" aria-label="审批队列" className={cn('flex gap-2 overflow-x-auto scrollbar-hide', className)}>
      {tabs.map((t) => {
        const active = pathname === t.path
        return (
          <button
            key={t.path}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => !active && navigate(t.path, { replace: true })}
            className={cn(
              'flex-shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-tag text-sm border transition-colors',
              active
                ? 'bg-primary border-primary text-white font-medium'
                : 'bg-[var(--surface)] border-[var(--line)] text-[var(--text-dim)] hover:border-[var(--color-border-medium)]'
            )}
          >
            {t.label}
            {t.n !== undefined && t.n > 0 && (
              <span className={cn('num text-xs', active ? 'text-white/80' : 'text-[var(--text-faint)]')}>{t.n}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
