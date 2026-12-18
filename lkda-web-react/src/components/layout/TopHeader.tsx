import { useNavigate } from 'react-router-dom'
import { useState, useRef, useEffect } from 'react'
import { Bell, LogOut, Lock, User, ChevronDown, Search } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useNotifyStore } from '@/stores/notifyStore'
import { useBrandStore } from '@/stores/brandStore'
import BrandLogo from '@/components/brand/BrandLogo'
import { ROLE_LABEL } from './menuIcons'

/**
 * 顶栏：白底 + 1px 细边框。
 * 电脑端中间是全局搜索（Ctrl/⌘+K 聚焦，回车在案卷目录里检索），右侧通知与用户菜单；
 * 手机端只留品牌、搜索与通知 —— 完整菜单和个人入口在底部导航「我的」。
 */
export default function TopHeader() {
  const navigate = useNavigate()
  const { userInfo, logout } = useAuthStore()
  const { todoCount } = useNotifyStore()
  const appName = useBrandStore((s) => s.appName)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const userMenuRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false)
      }
    }
    function handleShortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleShortcut)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleShortcut)
    }
  }, [])

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const handleBellClick = () => {
    const role = userInfo?.role
    if (role === 'archive_admin') navigate('/approve/review')
    else if (role === 'company_leader') navigate('/approve/history')
    else navigate('/borrow/my')
  }

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const k = keyword.trim()
    navigate(k ? `/volume/list?keyword=${encodeURIComponent(k)}` : '/volume/list')
    searchRef.current?.blur()
  }

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

  return (
    <header className="h-[calc(56px+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] md:pr-4 flex-shrink-0 flex items-center gap-3 sticky top-0 z-50 bg-[var(--surface)] border-b border-[var(--line)] text-[var(--text)]">
      {/* 品牌 */}
      <button
        type="button"
        onClick={() => navigate('/dashboard')}
        className="flex items-center gap-2.5 min-w-0 lg:w-[196px] flex-shrink-0"
        aria-label={`${appName}首页`}
      >
        <BrandLogo size={28} />
        <span className="text-[15px] font-semibold truncate">{appName}</span>
      </button>

      {/* 全局搜索（电脑 / 平板） */}
      <form onSubmit={submitSearch} className="hidden md:flex flex-1 justify-center" role="search">
        <label className="flex items-center gap-2 w-full max-w-[440px] h-9 pl-3 pr-2 rounded-btn border border-[var(--line)] bg-[var(--bg)] text-[var(--text-faint)] focus-within:border-primary focus-within:bg-[var(--surface)] focus-within:ring-2 focus-within:ring-primary/15">
          <Search size={16} aria-hidden="true" />
          <input
            ref={searchRef}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索案卷题名、档号、主题词"
            aria-label="全局搜索"
            className="flex-1 min-w-0 bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--text-faint)] outline-none"
          />
          <kbd className="hidden lg:inline-flex items-center h-5 px-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[11px] text-[var(--text-faint)] font-sans">
            {isMac ? '⌘ K' : 'Ctrl K'}
          </kbd>
        </label>
      </form>
      <span className="flex-1 md:hidden" />

      {/* 右侧 */}
      <div className="flex items-center gap-1 flex-shrink-0">
        <button
          type="button"
          onClick={() => navigate('/volume/list')}
          aria-label="搜索案卷"
          className="md:hidden flex items-center justify-center w-11 h-11 rounded-btn text-[var(--text)] hover:bg-[var(--surface-2)]"
        >
          <Search size={20} />
        </button>

        <button
          type="button"
          onClick={handleBellClick}
          aria-label={todoCount > 0 ? `待办 ${todoCount} 项` : '待办'}
          className="relative flex items-center justify-center w-11 h-11 md:w-9 md:h-9 rounded-btn text-[var(--text)] hover:bg-[var(--surface-2)]"
        >
          <Bell size={19} />
          {todoCount > 0 && (
            <span className="absolute top-1.5 right-1.5 md:-top-0.5 md:-right-0.5 min-w-[16px] h-4 px-1 bg-red-700 text-white text-[10px] font-semibold rounded-full flex items-center justify-center num">
              {todoCount > 99 ? '99+' : todoCount}
            </span>
          )}
        </button>

        {/* 用户菜单（电脑 / 平板） */}
        <div className="relative hidden md:block" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            aria-expanded={userMenuOpen}
            aria-haspopup="menu"
            className="flex items-center gap-2 h-9 pl-1 pr-2 rounded-btn hover:bg-[var(--surface-2)]"
          >
            <span className="w-7 h-7 rounded-full bg-primary-soft text-primary flex items-center justify-center text-xs font-semibold flex-shrink-0">
              {userInfo?.nickname?.[0] ?? 'U'}
            </span>
            <span className="text-sm font-medium max-w-[96px] truncate">{userInfo?.nickname}</span>
            <ChevronDown size={14} className="text-[var(--text-faint)]" />
          </button>

          {userMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-52 rounded-card border border-[var(--line)] bg-[var(--surface)] shadow-pop py-1 z-50 overflow-hidden"
            >
              <div className="px-4 py-2.5 border-b border-[var(--line)]">
                <div className="text-sm font-medium text-[var(--text)] truncate">{userInfo?.nickname}</div>
                <div className="text-xs text-[var(--text-faint)] mt-0.5">
                  {ROLE_LABEL[userInfo?.role ?? ''] ?? userInfo?.role}
                </div>
              </div>
              <button
                role="menuitem"
                onClick={() => {
                  setUserMenuOpen(false)
                  navigate('/profile')
                }}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-[var(--text)] hover:bg-[var(--surface-2)]"
              >
                <User size={16} />
                个人中心
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  setUserMenuOpen(false)
                  navigate('/profile/password')
                }}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-[var(--text)] hover:bg-[var(--surface-2)]"
              >
                <Lock size={16} />
                修改密码
              </button>
              <div className="my-1 border-t border-[var(--line)]" />
              <button
                role="menuitem"
                onClick={handleLogout}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-red-700 hover:bg-red-50"
              >
                <LogOut size={16} />
                退出登录
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
