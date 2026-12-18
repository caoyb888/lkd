import * as React from 'react'
import { cn } from '@/lib/utils'

interface PageHeaderProps {
  title: React.ReactNode
  /** 标题右侧的操作（手机端常放「新建」等主按钮） */
  actions?: React.ReactNode
  className?: string
}

export default function PageHeader({ title, actions, className }: PageHeaderProps) {
  return (
    <div className={cn('mb-3 flex items-center justify-between gap-3', className)}>
      <h2 className="text-xl md:text-2xl font-semibold text-slate-title min-w-0 truncate">{title}</h2>
      {actions && <div className="flex items-center gap-2 flex-shrink-0">{actions}</div>}
    </div>
  )
}
