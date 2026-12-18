import axios from 'axios'
import { toast } from 'sonner'
import { FileApi, originalDisplayName } from '@/api/file'
import { saveBlob, openBlankWindow, showBlobIn } from '@/lib/blob'

export { saveBlob }

/** 错误提示：网络/HTTP 错误已由 http 拦截器提示，这里只补业务错误（JSON 包在 blob 里） */
function toastBusinessError(e: unknown) {
  if (e instanceof Error && !axios.isAxiosError(e) && e.message) toast.error(e.message)
}

/** 经后端鉴权接口下载电子原文；失败时提示，不抛出 */
export async function downloadOriginal(recordId: number, year: string, storedName?: string) {
  try {
    const blob = await FileApi.downloadOriginal(recordId, year)
    saveBlob(blob, originalDisplayName(storedName) || `原文-${recordId}`)
  } catch (e) {
    toastBusinessError(e)
  }
}

/** 在新标签页查看电子原文（PDF、照片）；必须在点击事件里同步调用 */
export async function viewOriginal(recordId: number, year: string, storedName?: string) {
  const win = openBlankWindow()
  try {
    const blob = await FileApi.downloadOriginal(recordId, year)
    showBlobIn(win, blob, originalDisplayName(storedName) || `原文-${recordId}`)
  } catch (e) {
    win?.close()
    toastBusinessError(e)
  }
}
