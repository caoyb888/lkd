/**
 * 二进制下载的公共处理。
 * 后端业务错误时仍返回 HTTP 200 + JSON，blob 响应不经过统一解包，需要在这里识别。
 */

/** blob 实际是 JSON 错误时抛出其中的 msg */
export async function unwrapBlob(blob: Blob, fallback = '下载失败'): Promise<Blob> {
  if (blob.type.includes('application/json')) {
    let msg = fallback
    try {
      msg = (JSON.parse(await blob.text()) as { msg?: string }).msg || msg
    } catch {
      // 保持默认提示
    }
    throw new Error(msg)
  }
  return blob
}

const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
}

/** 浏览器能直接打开查看的类型（其余只能下载） */
export function canPreview(filename?: string | null): boolean {
  const ext = filename?.split('.').pop()?.toLowerCase() ?? ''
  return ext in MIME_BY_EXT
}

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

/**
 * 在新标签页打开 Blob（PDF、图片）。手机浏览器会用自带的查看器打开，可再分享或打印。
 *
 * 弹窗拦截：window.open 必须在点击的同步阶段调用，所以先调用 openBlankWindow()
 * 拿到窗口，等数据下载完再把地址填进去。拿不到窗口时退回为下载。
 */
export function openBlankWindow(): Window | null {
  const win = window.open('', '_blank')
  if (win) {
    win.document.title = '正在加载…'
    win.document.body.style.cssText = 'font:14px sans-serif;color:#666;padding:24px'
    win.document.body.textContent = '正在加载文件，请稍候…'
  }
  return win
}

export function showBlobIn(win: Window | null, blob: Blob, filename: string) {
  const ext = filename.split('.').pop()?.toLowerCase() ?? ''
  const typed = MIME_BY_EXT[ext] && blob.type !== MIME_BY_EXT[ext]
    ? new Blob([blob], { type: MIME_BY_EXT[ext] })
    : blob
  if (!win || win.closed) {
    saveBlob(typed, filename)
    return
  }
  const url = URL.createObjectURL(typed)
  win.location.href = url
  // 新窗口加载需要时间，延迟释放
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
