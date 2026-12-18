import { useEffect, useRef, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { toast } from 'sonner'
import { Camera, Download, Paperclip, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerBody,
  DrawerFooter,
  DrawerCloseButton,
} from '@/components/ui/drawer'
import { FileApi, originalDisplayName, type ArchiveFileSaveDTO } from '@/api/file'
import { useDictStore } from '@/stores/dictStore'
import type { ArchiveFileListVO } from '@/types/vo'
import { KeywordInput, DateStringField, FieldLabel, ErrorText } from './fields'
import { downloadOriginal } from './download'
import { useMobile } from '@/hooks/useMobile'
import {
  ORIGINAL_ACCEPT,
  ORIGINAL_TYPES_DESC,
  UPLOAD_MAX_MB,
  checkOriginalFile,
  formatFileSize,
  normalizeOriginalFile,
} from '@/lib/upload'

const fileSchema = z.object({
  fileTitle: z.string().trim().min(1, '请输入文件标题').max(200, '不超过 200 字'),
  seqNo: z.number().min(1, '顺序号最小为 1'),
  fileNo: z.string().optional(),
  responsible: z.string().optional(),
  pages: z.number().optional(),
  securityLevel: z.string().optional(),
  archiveDate: z.string().optional(),
  keywords: z.string().optional(),
  remark: z.string().optional(),
})
type FileFormData = z.infer<typeof fileSchema>

export interface FileVolumeRef {
  archiveNo: string
  volumeNo: string
  year: string
}

interface FileEditDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  volume: FileVolumeRef
  /** 编辑时传入；新建为 null */
  file: ArchiveFileListVO | null
  /** 新建时的默认顺序号 */
  nextSeqNo: number
  onSaved: () => void
}

function toFormValues(file: ArchiveFileListVO | null, nextSeqNo: number): FileFormData {
  return {
    fileTitle: file?.fileTitle ?? '',
    seqNo: file?.seqNo ?? nextSeqNo,
    fileNo: file?.fileNo ?? '',
    responsible: file?.responsible ?? '',
    pages: file?.pages || undefined,
    securityLevel: file?.securityLevel ?? '',
    archiveDate: file?.archiveDate ?? '',
    keywords: file?.keywords ?? '',
    remark: file?.remark ?? '',
  }
}

/**
 * 卷内文件 新建/编辑 共用抽屉。
 * 先保存著录信息，选择了电子原文则再上传（显示进度）。
 */
export default function FileEditDrawer({
  open,
  onOpenChange,
  volume,
  file,
  nextSeqNo,
  onSaved,
}: FileEditDrawerProps) {
  const isEdit = !!file
  const dictStore = useDictStore()
  const securityOptions = dictStore.getItems('security_level')

  const form = useForm<FileFormData>({
    resolver: zodResolver(fileSchema),
    defaultValues: toFormValues(file, nextSeqNo),
  })

  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const isMobile = useMobile()
  const previewUrl = usePreviewUrl(pendingFile)

  function pickFile(picked: File | undefined) {
    if (!picked) return
    const f = normalizeOriginalFile(picked)
    const err = checkOriginalFile(f)
    if (err) {
      toast.error(err)
      return
    }
    setPendingFile(f)
  }

  // 每次打开按当前目标重置表单
  useEffect(() => {
    if (!open) return
    form.reset(toFormValues(file, nextSeqNo))
    setPendingFile(null)
    setProgress(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, file?.recordId])

  async function onSubmit(data: FileFormData) {
    const payload: ArchiveFileSaveDTO = {
      archiveNo: volume.archiveNo,
      volumeNo: volume.volumeNo,
      year: volume.year,
      seqNo: data.seqNo,
      fileNo: data.fileNo || undefined,
      fileTitle: data.fileTitle.trim(),
      responsible: data.responsible || undefined,
      pages: data.pages || undefined,
      securityLevel: data.securityLevel || undefined,
      archiveDate: data.archiveDate || undefined,
      keywords: data.keywords || undefined,
      remark: data.remark || undefined,
    }

    setSaving(true)
    let recordId = file?.recordId
    try {
      if (file) {
        await FileApi.update(file.recordId, file.year, payload)
      } else {
        recordId = (await FileApi.save(payload)).recordId
      }
    } catch {
      // 错误已由 http 拦截器提示
      setSaving(false)
      return
    }

    let uploadFailed = false
    if (pendingFile && recordId) {
      setProgress(0)
      try {
        await FileApi.uploadOriginal(recordId, volume.year, pendingFile, setProgress)
      } catch {
        uploadFailed = true
      }
    }

    setSaving(false)
    setProgress(null)
    if (uploadFailed) {
      toast.warning('文件信息已保存，电子原文上传失败，可在编辑中重新上传')
    } else {
      toast.success(isEdit ? '文件信息已更新' : '文件已新建')
    }
    onOpenChange(false)
    onSaved()
  }

  const errors = form.formState.errors

  return (
    <Drawer open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DrawerContent aria-describedby={undefined}>
        <DrawerHeader>
          <DrawerTitle>{isEdit ? '编辑卷内文件' : '新建卷内文件'}</DrawerTitle>
          <DrawerCloseButton />
        </DrawerHeader>
        <DrawerBody>
          <form
            id="file-edit-form"
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
          >
            <div>
              <FieldLabel>关联案卷</FieldLabel>
              <Input value={volume.archiveNo} disabled className="font-mono" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel required>顺序号</FieldLabel>
                <Controller
                  name="seqNo"
                  control={form.control}
                  render={({ field }) => (
                    <NumberInput value={field.value} onChange={field.onChange} min={1} max={9999} />
                  )}
                />
                <ErrorText message={errors.seqNo?.message} />
              </div>
              <div>
                <FieldLabel>文件编号</FieldLabel>
                <Input {...form.register('fileNo')} placeholder="可选" />
              </div>
            </div>

            <div>
              <FieldLabel required>文件标题</FieldLabel>
              <Input {...form.register('fileTitle')} placeholder="请输入文件标题" maxLength={200} />
              <ErrorText message={errors.fileTitle?.message} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>责任者</FieldLabel>
                <Input {...form.register('responsible')} placeholder="可选" />
              </div>
              <div>
                <FieldLabel>页数</FieldLabel>
                <Controller
                  name="pages"
                  control={form.control}
                  render={({ field }) => (
                    <NumberInput
                      value={field.value ?? 0}
                      onChange={field.onChange}
                      min={0}
                      max={99999}
                    />
                  )}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>密级</FieldLabel>
                <Controller
                  name="securityLevel"
                  control={form.control}
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger>
                        <SelectValue placeholder="请选择密级" />
                      </SelectTrigger>
                      <SelectContent>
                        {securityOptions.map((item) => (
                          <SelectItem key={item.itemValue} value={item.itemValue}>
                            {item.itemLabel}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
              <div>
                <FieldLabel>归档日期</FieldLabel>
                <Controller
                  name="archiveDate"
                  control={form.control}
                  render={({ field }) => (
                    <DateStringField
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="请选择日期"
                    />
                  )}
                />
              </div>
            </div>

            <div>
              <FieldLabel>主题词</FieldLabel>
              <Controller
                name="keywords"
                control={form.control}
                render={({ field }) => (
                  <KeywordInput value={field.value} onChange={field.onChange} />
                )}
              />
            </div>

            {/* 电子原文 */}
            <div>
              <FieldLabel>电子原文</FieldLabel>
              {isEdit && file?.originalPath && !pendingFile && (
                <div className="mb-2 flex items-center gap-2 rounded-btn bg-[var(--color-bg-soft)] px-3 py-2 text-sm">
                  <Paperclip size={14} className="shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 truncate" title={originalDisplayName(file.originalPath)}>
                    {originalDisplayName(file.originalPath)}
                  </span>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-7 px-1.5"
                    onClick={() => downloadOriginal(file.recordId, file.year, file.originalPath)}
                  >
                    <Download size={13} className="mr-0.5" />
                    下载
                  </Button>
                </div>
              )}
              <input
                ref={inputRef}
                type="file"
                accept={ORIGINAL_ACCEPT}
                className="hidden"
                onChange={(e) => {
                  pickFile(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              {/* capture 直接调起后置相机；桌面浏览器会忽略该属性 */}
              <input
                ref={cameraRef}
                type="file"
                accept="image/jpeg,image/png"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  pickFile(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              {pendingFile ? (
                <div className="flex items-center gap-2 rounded-btn border border-primary/40 px-3 py-2 text-sm">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt="照片预览"
                      className="h-12 w-12 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <Paperclip size={14} className="shrink-0 text-primary" />
                  )}
                  <span className="min-w-0 flex-1 truncate" title={pendingFile.name}>
                    {pendingFile.name}
                  </span>
                  <span className="shrink-0 text-xs text-[var(--text-faint)]">
                    {formatFileSize(pendingFile.size)}
                  </span>
                  {!saving && (
                    <button
                      type="button"
                      aria-label="移除所选文件"
                      onClick={() => setPendingFile(null)}
                      className="rounded-full p-1 hover:bg-primary/10"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex gap-2">
                  {isMobile && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 flex-1"
                      onClick={() => cameraRef.current?.click()}
                    >
                      <Camera size={16} className="mr-1.5" />
                      拍照
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    className={isMobile ? 'h-11 flex-1' : 'w-full'}
                    onClick={() => inputRef.current?.click()}
                  >
                    <Paperclip size={14} className="mr-1.5" />
                    {isEdit && file?.originalPath
                      ? isMobile ? '替换原文' : '重新选择（替换原文）'
                      : '选择文件'}
                  </Button>
                </div>
              )}
              {progress !== null && (
                <div className="mt-2">
                  <div className="h-1.5 overflow-hidden rounded-full bg-[var(--color-bg-soft)]">
                    <div
                      className="h-full bg-primary transition-[width]"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-body">正在上传 {progress}%</p>
                </div>
              )}
              <p className="mt-1 text-[11px] text-[var(--text-faint)]">
                支持 {ORIGINAL_TYPES_DESC}，单个不超过 {UPLOAD_MAX_MB} MB；保存后上传
              </p>
            </div>

            <div>
              <FieldLabel>备注</FieldLabel>
              <textarea
                {...form.register('remark')}
                rows={3}
                maxLength={500}
                placeholder="可选"
                className="w-full resize-y rounded-btn border border-[var(--color-border-light)] bg-[var(--color-bg-main)] px-3 py-2 text-sm text-[var(--color-slate-title)] placeholder:text-[var(--text-faint)] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>
          </form>
        </DrawerBody>
        <DrawerFooter>
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button type="submit" form="file-edit-form" loading={saving}>
            {isEdit ? '保存修改' : '新建文件'}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}

/** 所选文件是图片时生成本地预览地址，切换或卸载时释放 */
function usePreviewUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) {
      setUrl(null)
      return
    }
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  return url
}
