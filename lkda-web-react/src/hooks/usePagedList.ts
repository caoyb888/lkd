import { useEffect, useMemo, useState } from 'react'
import { useInfiniteQuery, useQuery, keepPreviousData, type QueryKey } from '@tanstack/react-query'
import type { Page } from '@/types/api'
import { useMobile } from './useMobile'

interface Options<T> {
  /**
   * 查询键（含筛选条件）。会在末尾追加 'page' / 'infinite'，
   * 所以按前缀 invalidateQueries 的写法照常生效。
   */
  queryKey: QueryKey
  fetchPage: (current: number, size: number) => Promise<Page<T>>
  pageSize: number
  enabled?: boolean
  /** 去重用的唯一键：滚动加载期间数据有增删时，相邻两页可能出现重复行 */
  getKey?: (item: T) => string | number
}

/**
 * 列表分页：电脑端用页码，手机端滚动到底自动加载下一页。
 * 筛选条件（queryKey）变化时，页码回到第 1 页。
 */
export function usePagedList<T>({ queryKey, fetchPage, pageSize, enabled = true, getKey }: Options<T>) {
  const isMobile = useMobile()
  const [page, setPage] = useState(1)
  const keyHash = JSON.stringify(queryKey)
  useEffect(() => setPage(1), [keyHash])

  const paged = useQuery({
    queryKey: [...queryKey, 'page', page],
    queryFn: () => fetchPage(page, pageSize),
    enabled: enabled && !isMobile,
    placeholderData: keepPreviousData,
  })

  const infinite = useInfiniteQuery({
    queryKey: [...queryKey, 'infinite'],
    queryFn: ({ pageParam }) => fetchPage(pageParam, pageSize),
    initialPageParam: 1,
    getNextPageParam: (last, all) => {
      const loaded = all.reduce((n, p) => n + p.records.length, 0)
      return last.records.length > 0 && loaded < last.total ? all.length + 1 : undefined
    },
    enabled: enabled && isMobile,
  })

  const mobileRecords = useMemo(() => {
    const all = infinite.data?.pages.flatMap((p) => p.records) ?? []
    if (!getKey) return all
    const seen = new Set<string | number>()
    return all.filter((r) => {
      const k = getKey(r)
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [infinite.data])

  const total = isMobile
    ? (infinite.data?.pages[infinite.data.pages.length - 1]?.total ?? 0)
    : (paged.data?.total ?? 0)

  return {
    isMobile,
    records: isMobile ? mobileRecords : (paged.data?.records ?? []),
    total,
    isLoading: isMobile ? infinite.isLoading : paged.isLoading,
    /** 电脑端页码 */
    page,
    setPage,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    /** 手机端滚动加载 */
    hasMore: !!infinite.hasNextPage,
    loadingMore: infinite.isFetchingNextPage,
    loadMore: () => {
      if (infinite.hasNextPage && !infinite.isFetchingNextPage) infinite.fetchNextPage()
    },
    /** 下拉刷新 */
    refresh: () => (isMobile ? infinite.refetch() : paged.refetch()),
  }
}
