import { useLocation, useNavigate } from 'react-router-dom'
import { Home, FolderOpen, BookOpen, User } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useUiStore } from '@/stores/uiStore'
import { useVisualViewport } from '@/hooks/useVisualViewport'
import { useNotifyStore } from '@/stores/notifyStore'

/**
 * 手机底部 4 项导航：首页（待办）/ 档案库 / 借阅 / 我的。
 * 「我的」打开个人与完整菜单面板（MobileDrawer），不占路由。
 */
export default function BottomNav({ onOpenMine, mineOpen }: { onOpenMine: () => void; mineOpen: boolean }) {
  const navigate = useNavigate()
  const location = useLocation()
  const hasActionBar = useUiStore((s) => s.actionBars > 0)
  const keyboardHeight = useVisualViewport()
  const todoCount = useNotifyStore((s) => s.todoCount)

  // 页面有底部操作栏、或键盘弹起时不显示导航，避免遮挡
  if (hasActionBar || keyboardHeight > 0) return null

  const p = location.pathname
  const items = [
    { key: 'home', title: '首页', icon: Home, active: p === '/' || p === '/dashboard', go: () => navigate('/dashboard'), badge: todoCount },
    { key: 'volume', title: '档案库', icon: FolderOpen, active: p.startsWith('/volume') || p.startsWith('/file') || p.startsWith('/print'), go: () => navigate('/volume/list') },
    { key: 'borrow', title: '借阅', icon: BookOpen, active: p.startsWith('/borrow'), go: () => navigate('/borrow/my') },
    { key: 'mine', title: '我的', icon: User, active: mineOpen || p.startsWith('/profile'), go: onOpenMine },
  ]

  return (
    <nav
      aria-label="底部导航"
      className="md:hidden fixed bottom-0 left-0 right-0 h-[calc(3.5rem+env(safe-area-inset-bottom))] bg-[var(--surface)] border-t border-[var(--line)] grid grid-cols-4 z-50 pb-[env(safe-area-inset-bottom)]"
    >
      {items.map((item) => {
        const Icon = item.icon
        return (
          <button
            key={item.key}
            type="button"
            onClick={item.go}
            aria-current={item.active && item.key !== 'mine' ? 'page' : undefined}
            className={cn(
              'relative flex flex-col items-center justify-center gap-0.5 h-14',
              item.active ? 'text-primary' : 'text-[var(--text-faint)]'
            )}
          >
            <span className="relative">
              <Icon size={22} strokeWidth={item.active ? 2.2 : 1.8} />
              {!!item.badge && item.badge > 0 && (
                <span className="absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-red-700 text-white text-[10px] font-semibold flex items-center justify-center num">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </span>
            <span className={cn('text-[11px]', item.active && 'font-semibold')}>{item.title}</span>
          </button>
        )
      })}
    </nav>
  )
}
