import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

type StatusTagType = 'archive' | 'stock' | 'borrow'

interface StatusTagProps {
  type?: StatusTagType
  value?: number
  remainDays?: number
  /** 旧 API 兼容（直接传入 status + label） */
  status?: number
  label?: string
}

/**
 * 状态色（静谧深靛规范）：
 *   已归档/通过 → 翡翠绿；待审核/待确认/待审批 → 琥珀；逾期/驳回 → 红；
 *   草稿/已销毁 → 中性灰；借阅中/借出 → 浅靛（不用红，红只留给逾期）。
 */
const TAG = {
  neutral: 'bg-gray-100 text-gray-600',
  pending: 'bg-amber-50 text-amber-800',
  done: 'bg-emerald-50 text-emerald-800',
  danger: 'bg-red-50 text-red-800',
  brand: 'bg-primary-soft text-primary',
} as const

const archiveMap: Record<number, { label: string; className: string }> = {
  0: { label: '草稿', className: TAG.neutral },
  1: { label: '待审核', className: TAG.pending },
  2: { label: '待确认', className: TAG.pending },
  3: { label: '已归档', className: TAG.done },
  10: { label: '销毁待审批', className: TAG.pending },
  11: { label: '已销毁', className: TAG.neutral },
}

const stockMap: Record<number, { label: string; className: string }> = {
  1: { label: '在库', className: TAG.neutral },
  0: { label: '借出', className: TAG.brand },
}

function getBorrowStyle(status: number, remainDays?: number): { label: string; className: string } {
  if (status === 0) return { label: '待审批', className: TAG.pending }
  if (status === 1) {
    const days = remainDays ?? 999
    if (days <= 0) return { label: `逾期${Math.abs(days)}天`, className: TAG.danger }
    if (days <= 3) return { label: `即将到期·剩余${days}天`, className: TAG.pending }
    return { label: `已借出·剩余${days}天`, className: TAG.brand }
  }
  if (status === 2) return { label: '已驳回', className: TAG.danger }
  if (status === 3) return { label: '已归还', className: TAG.done }
  if (status === 4) {
    if (remainDays !== undefined && remainDays < 0) {
      return { label: `已逾期 ${Math.abs(remainDays)} 天`, className: TAG.danger }
    }
    return { label: '逾期未还', className: TAG.danger }
  }
  return { label: String(status), className: TAG.neutral }
}

export default function StatusTag({ type, value, remainDays, status, label }: StatusTagProps) {
  /* ── 旧 API 兼容 ─────────────────────────────────────────── */
  if (label !== undefined && status !== undefined) {
    const variant =
      status === 3
        ? 'success'
        : status === 1 || status === 2
          ? 'warning'
          : 'default'
    return <Badge variant={variant as 'default' | 'success' | 'warning'}>{label}</Badge>
  }

  const numValue = Number(value ?? status ?? 0)

  if (type === 'archive') {
    const style = archiveMap[numValue] ?? { label: String(numValue), className: TAG.neutral }
    return (
      <span className={cn('inline-flex items-center rounded-tag px-2 py-0.5 text-xs font-medium whitespace-nowrap', style.className)}>
        {style.label}
      </span>
    )
  }

  if (type === 'stock') {
    const style = stockMap[numValue] ?? { label: String(numValue), className: TAG.neutral }
    return (
      <span className={cn('inline-flex items-center rounded-tag px-2 py-0.5 text-xs font-medium whitespace-nowrap', style.className)}>
        {style.label}
      </span>
    )
  }

  if (type === 'borrow') {
    const style = getBorrowStyle(numValue, remainDays)
    return (
      <span className={cn('inline-flex items-center rounded-tag px-2 py-0.5 text-xs font-medium whitespace-nowrap', style.className)}>
        {style.label}
      </span>
    )
  }

  return <Badge>{label ?? String(numValue)}</Badge>
}
