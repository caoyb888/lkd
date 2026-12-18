import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronRight, Lock, LogOut, User, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/authStore'
import { rawMenuTree, filterMenuTree, type MenuItem } from '@/lib/menu'
import { menuIcons, ROLE_LABEL } from './menuIcons'

interface MobileDrawerProps {
  open: boolean
  onClose: () => void
}

/**
 * 手机「我的」面板：个人信息 + 全部功能菜单 + 账号操作。
 * 从右侧滑入，底部导航「我的」打开。
 */
export default function MobileDrawer({ open, onClose }: MobileDrawerProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const { userInfo, logout } = useAuthStore()
  const menuTree = filterMenuTree(rawMenuTree, userInfo?.role)
  const [openedKeys, setOpenedKeys] = useState<string[]>([])

  const toggleSubMenu = (path: string) =>
    setOpenedKeys((prev) => (prev.includes(path) ? prev.filter((k) => k !== path) : [...prev, path]))

  const go = (path: string) => {
    navigate(path)
    onClose()
  }

  const isActive = (path: string) => location.pathname === path
  const isChildActive = (children?: MenuItem[]) => children?.some((c) => location.pathname === c.path)

  return (
    <>
      <div
        className={cn(
          'fixed inset-0 bg-gray-900/40 z-[60] transition-opacity duration-200 lg:hidden',
          open ? 'opacity-100' : 'opacity-0 pointer-events-none'
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="我的"
        aria-hidden={!open}
        className={cn(
          'fixed top-0 right-0 bottom-0 w-[min(320px,88vw)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pr-[env(safe-area-inset-right)] bg-[var(--bg)] z-[70] transition-transform duration-200 lg:hidden flex flex-col',
          open ? 'translate-x-0' : 'translate-x-full invisible'
        )}
      >
        {/* 个人信息 */}
        <div className="bg-[var(--surface)] border-b border-[var(--line)] px-4 pt-3 pb-4">
          <div className="flex justify-end">
            <button
              onClick={onClose}
              aria-label="关闭"
              className="w-10 h-10 -mr-2 flex items-center justify-center rounded-btn text-[var(--text-faint)] hover:bg-[var(--surface-2)]"
            >
              <X size={20} />
            </button>
          </div>
          <div className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-full bg-primary-soft text-primary flex items-center justify-center text-lg font-semibold">
              {userInfo?.nickname?.[0] ?? 'U'}
            </span>
            <div className="min-w-0">
              <div className="text-base font-semibold text-[var(--text)] truncate">{userInfo?.nickname}</div>
              <div className="text-[13px] text-[var(--text-faint)] mt-0.5">
                {ROLE_LABEL[userInfo?.role ?? ''] ?? userInfo?.role} · {userInfo?.username}
              </div>
            </div>
          </div>
        </div>

        {/* 功能菜单 */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-3" aria-label="全部功能">
          <div className="rounded-card bg-[var(--surface)] border border-[var(--line)] overflow-hidden">
            {menuTree.map((item, idx) => {
              const Icon = menuIcons[item.icon]
              const hasChildren = !!item.children?.length
              const isOpen = openedKeys.includes(item.path) || isChildActive(item.children)
              const rowCls = cn(
                'w-full flex items-center gap-3 px-4 h-12 text-[15px] text-left',
                idx > 0 && 'border-t border-[var(--line-soft)]'
              )
              if (!hasChildren) {
                return (
                  <button
                    key={item.path}
                    onClick={() => go(item.path)}
                    aria-current={isActive(item.path) ? 'page' : undefined}
                    className={cn(rowCls, isActive(item.path) ? 'text-primary font-medium' : 'text-[var(--text)]')}
                  >
                    {Icon && <Icon size={19} className="text-[var(--text-faint)]" />}
                    <span className="flex-1">{item.title}</span>
                    <ChevronRight size={16} className="text-[var(--text-faint)]" />
                  </button>
                )
              }
              return (
                <div key={item.path}>
                  <button onClick={() => toggleSubMenu(item.path)} aria-expanded={isOpen} className={cn(rowCls, 'text-[var(--text)]')}>
                    {Icon && <Icon size={19} className="text-[var(--text-faint)]" />}
                    <span className="flex-1">{item.title}</span>
                    <ChevronDown size={16} className={cn('text-[var(--text-faint)] transition-transform', isOpen && 'rotate-180')} />
                  </button>
                  {isOpen && (
                    <div className="pb-1">
                      {item.children!.map((child) => (
                        <button
                          key={child.path}
                          onClick={() => go(child.path)}
                          aria-current={isActive(child.path) ? 'page' : undefined}
                          className={cn(
                            'w-full flex items-center pl-[52px] pr-4 h-11 text-[14px] text-left',
                            isActive(child.path) ? 'text-primary font-medium bg-primary-soft' : 'text-[var(--text-dim)]'
                          )}
                        >
                          {child.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          <div className="rounded-card bg-[var(--surface)] border border-[var(--line)] overflow-hidden">
            <button onClick={() => go('/profile')} className="w-full flex items-center gap-3 px-4 h-12 text-[15px] text-[var(--text)]">
              <User size={19} className="text-[var(--text-faint)]" />
              <span className="flex-1 text-left">个人中心</span>
              <ChevronRight size={16} className="text-[var(--text-faint)]" />
            </button>
            <button onClick={() => go('/profile/password')} className="w-full flex items-center gap-3 px-4 h-12 text-[15px] text-[var(--text)] border-t border-[var(--line-soft)]">
              <Lock size={19} className="text-[var(--text-faint)]" />
              <span className="flex-1 text-left">修改密码</span>
              <ChevronRight size={16} className="text-[var(--text-faint)]" />
            </button>
          </div>

          <button
            onClick={() => {
              logout()
              onClose()
              navigate('/login')
            }}
            className="w-full flex items-center justify-center gap-2 h-12 rounded-card bg-[var(--surface)] border border-[var(--line)] text-[15px] text-red-700"
          >
            <LogOut size={18} />
            退出登录
          </button>
        </nav>
      </div>
    </>
  )
}
