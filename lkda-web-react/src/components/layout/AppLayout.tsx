import { Outlet, useLocation } from 'react-router-dom'
import { useState, useEffect, Suspense } from 'react'
import { cn } from '@/lib/utils'
import TopHeader from './TopHeader'
import Sidebar from './Sidebar'
import MobileDrawer from './MobileDrawer'
import BottomNav from './BottomNav'
import ErrorBoundary from '@/components/ErrorBoundary'
import PageLoading from './PageLoading'

const SIDEBAR_KEY = 'lkda_sidebar_collapsed'

export default function AppLayout() {
  const location = useLocation()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === '1')
  const [mineOpen, setMineOpen] = useState(false)

  // 换页时收起「我的」面板
  useEffect(() => {
    setMineOpen(false)
  }, [location.pathname])

  const toggleSidebar = () =>
    setSidebarCollapsed((prev) => {
      localStorage.setItem(SIDEBAR_KEY, prev ? '0' : '1')
      return !prev
    })

  return (
    <div className="h-screen h-dvh flex flex-col overflow-hidden bg-[var(--bg)]" style={{ maxHeight: '100dvh' }}>
      <div className="no-print">
        <TopHeader />
      </div>

      <div className="no-print">
        <MobileDrawer open={mineOpen} onClose={() => setMineOpen(false)} />
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="no-print">
          <Sidebar collapsed={sidebarCollapsed} onToggle={toggleSidebar} />
        </div>

        <main
          className={cn(
            'flex-1 overflow-y-auto overflow-x-hidden bg-[var(--bg)] transition-[margin] duration-200',
            sidebarCollapsed ? 'lg:ml-[64px]' : 'lg:ml-[220px]',
            'print:!ml-0'
          )}
        >
          <div className="p-4 md:p-6 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-6 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:px-6 min-h-full max-w-[1600px] print:p-0">
            <ErrorBoundary>
              <Suspense fallback={<PageLoading />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>

      <div className="no-print">
        <BottomNav onOpenMine={() => setMineOpen(true)} mineOpen={mineOpen} />
      </div>
    </div>
  )
}
