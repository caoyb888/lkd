import { useEffect, useRef } from 'react'
import { Loader2 } from 'lucide-react'

interface LoadMoreSentinelProps {
  /** 还有更多数据 */
  hasMore: boolean
  /** 正在加载下一页 */
  loading?: boolean
  onLoadMore: () => void
  /** 没有更多时的提示；传 null 不显示 */
  endText?: string | null
}

/**
 * 列表底部哨兵：滚动到可视区附近时自动加载下一页（手机端替代分页器）。
 * 同时保留一个可点击的按钮，IntersectionObserver 不可用时也能加载。
 */
export default function LoadMoreSentinel({
  hasMore,
  loading,
  onLoadMore,
  endText = '没有更多了',
}: LoadMoreSentinelProps) {
  const ref = useRef<HTMLDivElement>(null)
  const cb = useRef(onLoadMore)
  cb.current = onLoadMore

  useEffect(() => {
    const el = ref.current
    if (!el || !hasMore || loading || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) cb.current()
      },
      { rootMargin: '200px 0px' }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, loading])

  if (!hasMore) {
    return endText ? (
      <p className="py-4 text-center text-xs text-[var(--text-faint)]">{endText}</p>
    ) : null
  }

  return (
    <div ref={ref} className="flex justify-center py-4">
      {loading ? (
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-body">
          <Loader2 size={14} className="animate-spin" />
          加载中…
        </span>
      ) : (
        <button type="button" onClick={onLoadMore} className="text-xs text-primary">
          加载更多
        </button>
      )}
    </div>
  )
}
