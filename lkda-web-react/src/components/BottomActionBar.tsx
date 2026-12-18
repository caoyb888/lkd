import { useEffect } from 'react'
import { cn } from '@/lib/utils'
import { useVisualViewport } from '@/hooks/useVisualViewport'
import { useUiStore } from '@/stores/uiStore'

interface BottomActionBarProps {
  children: React.ReactNode
  className?: string
}

/**
 * 底部固定操作栏（手机端）。
 * - 挂载期间隐藏底部导航（两者都固定在底部，会互相遮挡）。
 * - 监听虚拟键盘，键盘弹起时跟随上移，不被顶出可视区。
 * - 底部留出刘海屏安全区。
 * 电脑端通过传入 className 自行控制布局（如 sticky）。
 */
export default function BottomActionBar({ children, className }: BottomActionBarProps) {
  const keyboardHeight = useVisualViewport()
  const registerActionBar = useUiStore((s) => s.registerActionBar)

  useEffect(() => registerActionBar(), [registerActionBar])

  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-0 z-30 border-t border-[var(--color-border-light)] bg-[var(--color-bg-main)] px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-2px_8px_rgba(0,0,0,0.04)] transition-[bottom] duration-200',
        className
      )}
      style={{
        bottom: keyboardHeight > 0 ? `${keyboardHeight}px` : undefined,
      }}
    >
      {children}
    </div>
  )
}
