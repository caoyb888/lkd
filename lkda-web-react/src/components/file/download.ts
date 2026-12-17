import axios from 'axios'
import { toast } from 'sonner'
import { FileApi, originalDisplayName } from '@/api/file'

/** 把 Blob 存为本地文件 */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // 延迟释放，避免部分移动浏览器还没开始下载就被回收
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** 经后端鉴权接口下载电子原文；失败时提示，不抛出 */
export async function downloadOriginal(recordId: number, year: string, storedName?: string) {
  try {
    const blob = await FileApi.downloadOriginal(recordId, year)
    saveBlob(blob, originalDisplayName(storedName) || `原文-${recordId}`)
  } catch (e) {
    // 网络/HTTP 错误已由 http 拦截器提示；这里只补业务错误（JSON 包在 blob 里）
    if (e instanceof Error && !axios.isAxiosError(e) && e.message) toast.error(e.message)
  }
}
