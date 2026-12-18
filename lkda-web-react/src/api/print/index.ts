import { Http } from '@/lib/http'
import { unwrapBlob } from '@/lib/blob'

export type PrintType = 'cover' | 'spine' | 'volume-catalogue' | 'file-catalogue' | 'all'

export const PrintApi = {
  /**
   * 下载指定案卷的 PDF 打印文件（二进制流）
   */
  downloadPdf: async (volumeId: number, year: string, type: PrintType = 'all') =>
    unwrapBlob(
      await Http.get<Blob>(`/print/volume/${volumeId}`, {
        params: { year, type },
        responseType: 'blob',
        // 卷内文件多时生成 PDF 较慢
        timeout: 120_000,
      }),
      'PDF 生成失败'
    ),
}
