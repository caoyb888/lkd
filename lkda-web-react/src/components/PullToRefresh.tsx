import { useEffect, useRef, useState } from 'react'
import { ArrowDown, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface PullToRefreshProps {
  onRefresh: () => Promise<unknown>
  children: React.ReactNode
  /** 只在手机端启用；电脑端直接渲染 children */
  enabled?: boolean
  /** 作用在内容容器上（可以是 grid 等布局） */
  className?: string
}

const THRESHOLD = 64
const MAX_PULL = 96

/** 找到最近的可滚动祖先（AppLayout 的 <main>） */
function scrollParent(el: HTMLElement | null): HTMLElement | null {
  let node = el?.parentElement ?? null
  while (node) {
    const oy = getComputedStyle(node).overflowY
    if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight) return node
    node = node.parentElement
  }
  return document.scrollingElement as HTMLElement | null
}

/**
 * 下拉刷新（手机端）。滚动容器在顶部时向下拖动超过阈值松手即刷新。
 * touchmove 需要非 passive 监听才能阻止容器回弹，所以用原生事件。
 */
export default function PullToRefresh({ onRefresh, children, enabled = true, className }: PullToRefreshProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const state = useRef({ startY: 0, active: false, pull: 0, refreshing: false })
  const refreshRef = useRef(onRefresh)
  refreshRef.current = onRefresh

  useEffect(() => {
    const root = rootRef.current
    if (!root || !enabled) return

    const onStart = (e: TouchEvent) => {
      if (state.current.refreshing || e.touches.length !== 1) return
      const sp = scrollParent(root)
      if (sp && sp.scrollTop > 0) return
      state.current.startY = e.touches[0].clientY
      state.current.active = true
    }
    const onMove = (e: TouchEvent) => {
      const s = state.current
      if (!s.active) return
      const dy = e.touches[0].clientY - s.startY
      if (dy <= 0) {
        if (s.pull !== 0) setPull((s.pull = 0))
        return
      }
      const sp = scrollParent(root)
      if (sp && sp.scrollTop > 0) {
        s.active = false
        return
      }
      e.preventDefault()
      // 阻尼：越往下越难拉
      s.pull = Math.min(MAX_PULL, dy * 0.5)
      setPull(s.pull)
    }
    const onEnd = () => {
      const s = state.current
      if (!s.active) return
      s.active = false
      if (s.pull >= THRESHOLD) {
        s.refreshing = true
        setRefreshing(true)
        setPull(THRESHOLD * 0.75)
        Promise.resolve(refreshRef.current())
          .catch(() => undefined)
          .finally(() => {
            s.refreshing = false
            s.pull = 0
            setRefreshing(false)
            setPull(0)
          })
      } else {
        s.pull = 0
        setPull(0)
      }
    }

    root.addEventListener('touchstart', onStart, { passive: true })
    root.addEventListener('touchmove', onMove, { passive: false })
    root.addEventListener('touchend', onEnd)
    root.addEventListener('touchcancel', onEnd)
    return () => {
      root.removeEventListener('touchstart', onStart)
      root.removeEventListener('touchmove', onMove)
      root.removeEventListener('touchend', onEnd)
      root.removeEventListener('touchcancel', onEnd)
    }
  }, [enabled])

  if (!enabled) return <div className={className}>{children}</div>

  const ready = pull >= THRESHOLD
  return (
    <div ref={rootRef} className="relative">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 flex justify-center"
        style={{ height: pull, opacity: pull > 8 || refreshing ? 1 : 0 }}
        aria-live="polite"
      >
        <span className="mt-auto mb-2 inline-flex items-center gap-1.5 text-xs text-slate-body">
          {refreshing ? (
            <>
              <Loader2 size={14} className="animate-spin text-primary" />
              正在刷新…
            </>
          ) : (
            <>
              <ArrowDown size={14} className={cn('transition-transform', ready && 'rotate-180')} />
              {ready ? '松开刷新' : '下拉刷新'}
            </>
          )}
        </span>
      </div>
      <div
        className={className}
        style={{
          transform: pull ? `translateY(${pull}px)` : undefined,
          transition: state.current.active ? 'none' : 'transform 0.2s',
        }}
      >
        {children}
      </div>
    </div>
  )
}
