import { useEffect } from 'react'
import axios from 'axios'
import { RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider, QueryCache, MutationCache } from '@tanstack/react-query'
import { router } from '@/routes'
import { Toaster, toast } from 'sonner'
import { useBrandStore } from '@/stores/brandStore'

/**
 * 经 http 拦截器的错误（业务错误 Result、axios 网络/HTTP 错误）已在拦截器里提示过，
 * 这里不再重复提示；只提示其它异常（如页面代码主动抛出的 Error）。
 */
function isHandledByHttp(error: unknown): boolean {
  if (axios.isAxiosError(error)) return true
  return !!error && typeof error === 'object' && 'code' in error && 'msg' in error
}

/** 业务错误（越权、数据不存在等）重试也不会成功 */
function isBusinessError(error: unknown): boolean {
  return !axios.isAxiosError(error) && isHandledByHttp(error)
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      if (isHandledByHttp(error)) return
      toast.error((error as Error)?.message || '数据加载失败，请稍后重试')
    },
  }),
  mutationCache: new MutationCache({
    onError: (error) => {
      if (isHandledByHttp(error)) return
      toast.error((error as Error)?.message || '操作失败，请稍后重试')
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) => !isBusinessError(error) && count < 2,
    },
  },
})

function App() {
  const loadBranding = useBrandStore((s) => s.load)
  useEffect(() => {
    loadBranding()
  }, [loadBranding])

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster position="top-center" richColors />
    </QueryClientProvider>
  )
}

export default App
