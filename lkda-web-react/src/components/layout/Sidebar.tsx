import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/authStore'
import { rawMenuTree, filterMenuTree, type MenuItem } from '@/lib/menu'
import { menuIcons } from './menuIcons'

interface SidebarProps {
  collapsed?: boolean
  onToggle?: () => void
}

/**
 * 电脑端侧栏：白底 220px，可折叠为 64px 纯图标导航。
 * 选中项 = 浅靛底 + 主色字；折叠时点分组直接进入该组第一项。
 */
export default function Sidebar({ collapsed = false, onToggle }: SidebarProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const { userInfo } = useAuthStore()
  const menuTree = filterMenuTree(rawMenuTree, userInfo?.role)
  const [openedKeys, setOpenedKeys] = useState<string[]>([])

  const toggleSubMenu = (path: string) =>
    setOpenedKeys((prev) => (prev.includes(path) ? prev.filter((k) => k !== path) : [...prev, path]))

  const isActive = (path: string) => location.pathname === path
  const isChildActive = (children?: MenuItem[]) => children?.some((c) => location.pathname.startsWith(c.path))

  const itemBase =
    'w-full flex items-center gap-2.5 rounded-btn text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'

  return (
    <aside
      className={cn(
        'hidden lg:flex flex-col fixed left-0 top-[56px] bottom-0 bg-[var(--surface)] border-r border-[var(--line)] transition-[width] duration-200 z-30',
        collapsed ? 'w-[64px]' : 'w-[220px]'
      )}
      aria-label="主导航"
    >
      <nav className={cn('flex-1 overflow-y-auto overflow-x-hidden py-3', collapsed ? 'px-2.5' : 'px-3')}>
        {menuTree.map((item) => {
          const Icon = menuIcons[item.icon]
          const hasChildren = !!item.children?.length
          const groupActive = isChildActive(item.children)
          const isOpen = openedKeys.includes(item.path) || groupActive

          if (!hasChildren) {
            const active = isActive(item.path)
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                title={collapsed ? item.title : undefined}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  itemBase,
                  'h-10 mb-0.5',
                  collapsed ? 'justify-center px-0' : 'px-3',
                  active ? 'bg-primary-soft text-primary font-medium' : 'text-[var(--text-dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                )}
              >
                {Icon && <Icon size={18} />}
                {!collapsed && <span className="truncate">{item.title}</span>}
              </button>
            )
          }

          if (collapsed) {
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.children![0].path)}
                title={item.title}
                aria-label={item.title}
                className={cn(
                  itemBase,
                  'h-10 mb-0.5 justify-center px-0',
                  groupActive ? 'bg-primary-soft text-primary' : 'text-[var(--text-dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                )}
              >
                {Icon && <Icon size={18} />}
              </button>
            )
          }

          return (
            <div key={item.path} className="mb-0.5">
              <button
                onClick={() => toggleSubMenu(item.path)}
                aria-expanded={isOpen}
                className={cn(
                  itemBase,
                  'h-10 px-3',
                  groupActive ? 'text-[var(--text)] font-medium' : 'text-[var(--text-dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                )}
              >
                {Icon && <Icon size={18} />}
                <span className="flex-1 text-left truncate">{item.title}</span>
                <ChevronDown size={14} className={cn('text-[var(--text-faint)] transition-transform', isOpen && 'rotate-180')} />
              </button>
              {isOpen && (
                <div className="mt-0.5 mb-1 space-y-0.5">
                  {item.children!.map((child) => {
                    const active = isActive(child.path)
                    return (
                      <button
                        key={child.path}
                        onClick={() => navigate(child.path)}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          itemBase,
                          'h-9 pl-[38px] pr-3 text-[13px]',
                          active ? 'bg-primary-soft text-primary font-medium' : 'text-[var(--text-dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                        )}
                      >
                        <span className="truncate">{child.title}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </nav>

      <div className={cn('border-t border-[var(--line)] py-2', collapsed ? 'px-2.5' : 'px-3')}>
        <button
          onClick={onToggle}
          aria-label={collapsed ? '展开侧栏' : '收起侧栏'}
          title={collapsed ? '展开侧栏' : '收起侧栏'}
          className={cn(itemBase, 'h-9 text-[var(--text-faint)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]', collapsed ? 'justify-center px-0' : 'px-3')}
        >
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          {!collapsed && <span className="text-[13px]">收起</span>}
        </button>
      </div>
    </aside>
  )
}
