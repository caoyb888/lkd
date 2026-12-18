/**
 * 电子原文上传规则（与后端 UploadFileValidator 白名单一致）。
 * 后端同时校验扩展名和文件头，这里只做提前提示，避免手机端白等一次上传。
 */
export const ORIGINAL_EXTENSIONS = ['pdf', 'docx', 'xlsx', 'zip', 'jpg', 'jpeg', 'png'] as const

/** <input accept>：扩展名 + 图片 MIME，部分安卓相册只认 MIME */
export const ORIGINAL_ACCEPT =
  ORIGINAL_EXTENSIONS.map((e) => `.${e}`).join(',') + ',image/jpeg,image/png'

export const ORIGINAL_TYPES_DESC = 'PDF、Word（docx）、Excel（xlsx）、ZIP、JPG、PNG 照片'

/** 单个文件上限（MB），与后端 UPLOAD_MAX_SIZE 保持一致，默认 100 */
export const UPLOAD_MAX_MB = Number(import.meta.env.VITE_UPLOAD_MAX_MB) || 100

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** 返回错误提示；通过返回 null */
export function checkOriginalFile(file: File): string | null {
  const dot = file.name.lastIndexOf('.')
  let ext = dot < 0 ? '' : file.name.slice(dot + 1).toLowerCase()
  // 部分手机拍照返回的文件名没有扩展名，按 MIME 判断
  if (!ext && file.type === 'image/jpeg') ext = 'jpg'
  if (!ext && file.type === 'image/png') ext = 'png'
  if (!(ORIGINAL_EXTENSIONS as readonly string[]).includes(ext)) {
    if (ext === 'heic' || ext === 'heif' || file.type.includes('heic')) {
      return '不支持 HEIC 格式照片。请在手机相机设置里改为"兼容性最佳"（JPG），或直接点"拍照"上传'
    }
    return `不支持的文件类型，只允许上传 ${ORIGINAL_TYPES_DESC}`
  }
  if (file.size === 0) return '文件是空的，请重新选择'
  if (file.size > UPLOAD_MAX_MB * 1024 * 1024) {
    return `文件 ${formatFileSize(file.size)}，超过 ${UPLOAD_MAX_MB} MB 上限`
  }
  return null
}

/**
 * 没有扩展名的拍照文件补上扩展名，否则后端白名单会拒绝。
 */
export function normalizeOriginalFile(file: File): File {
  if (file.name.includes('.')) return file
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/jpeg' ? 'jpg' : ''
  if (!ext) return file
  return new File([file], `${file.name || 'photo'}.${ext}`, { type: file.type })
}
