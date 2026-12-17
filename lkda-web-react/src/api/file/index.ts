import { Http } from '@/lib/http'
import type { ArchiveFileListVO, ArchiveFileDetailVO } from '@/types/vo'

/** 与后端 ArchiveFileSaveDTO 对齐：以档号 + 年度关联案卷 */
export interface ArchiveFileSaveDTO {
  /** 关联案卷的案卷号（写入用） */
  volumeNo: string
  /** 关联案卷的档号（定位键） */
  archiveNo: string
  year: string
  seqNo?: number
  fileNo?: string
  fileTitle: string
  responsible?: string
  pages?: number
  securityLevel?: string
  archiveDate?: string
  keywords?: string
  remark?: string
}

export interface FileSortDTO {
  recordId: number
  year: string
  seqNo: number
}

/** 电子原文上传、下载的超时（大文件） */
const ORIGINAL_TIMEOUT = 5 * 60 * 1000

/** 后端存储名为 {recordId}_{原始文件名}，展示时去掉前缀 */
export function originalDisplayName(stored?: string | null): string {
  return stored ? stored.replace(/^\d+_/, '') : ''
}

export const FileApi = {
  // 关联键为档号（全库唯一），后端按 archive_no + year 查询
  listByVolume: (archiveNo: string, year: string) =>
    Http.get<ArchiveFileListVO[]>(
      `/file/volume/${encodeURIComponent(archiveNo)}?year=${encodeURIComponent(year)}`
    ),

  detail: (id: number, year: string) =>
    Http.get<ArchiveFileDetailVO>(`/file/${id}?year=${encodeURIComponent(year)}`),

  save: (data: ArchiveFileSaveDTO) => Http.post<ArchiveFileDetailVO>('/file', data),

  update: (id: number, year: string, data: ArchiveFileSaveDTO) =>
    Http.put<void>(`/file/${id}?year=${encodeURIComponent(year)}`, data),

  delete: (id: number, year: string) =>
    Http.delete<void>(`/file/${id}?year=${encodeURIComponent(year)}`),

  batchSort: (items: FileSortDTO[]) => Http.put<void>('/file/sort', items),

  /** 上传电子原文（仅草稿且立卷人本人），返回存储文件名 */
  uploadOriginal: (
    id: number,
    year: string,
    file: File,
    onProgress?: (percent: number) => void
  ) => {
    const fd = new FormData()
    fd.append('file', file)
    return Http.post<string>(`/file/${id}/original?year=${encodeURIComponent(year)}`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: ORIGINAL_TIMEOUT,
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100))
      },
    })
  },

  /**
   * 下载电子原文。业务错误时后端仍返回 JSON（HTTP 200），
   * blob 响应不经过统一解包，这里识别后抛出错误信息。
   */
  downloadOriginal: async (id: number, year: string): Promise<Blob> => {
    const blob = await Http.get<Blob>(`/file/${id}/original?year=${encodeURIComponent(year)}`, {
      responseType: 'blob',
      timeout: ORIGINAL_TIMEOUT,
    })
    if (blob.type.includes('application/json')) {
      let msg = '下载失败'
      try {
        msg = (JSON.parse(await blob.text()) as { msg?: string }).msg || msg
      } catch {
        // 保持默认提示
      }
      throw new Error(msg)
    }
    return blob
  },
}
