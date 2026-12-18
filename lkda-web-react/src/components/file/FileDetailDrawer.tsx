import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, Eye, Loader2, Paperclip } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerBody,
  DrawerCloseButton,
} from '@/components/ui/drawer'
import { FileApi, originalDisplayName } from '@/api/file'
import { useDictStore } from '@/stores/dictStore'
import { downloadOriginal, viewOriginal } from './download'
import { canPreview } from '@/lib/blob'

interface FileDetailDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 要查看的文件；为 null 时不请求 */
  target: { recordId: number; year: string } | null
}

const show = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v))

function Row({ label, value, full }: { label: string; value: React.ReactNode; full?: boolean }) {
  return (
    <div className={full ? 'col-span-2' : undefined}>
      <dt className="text-xs text-[var(--text-faint)]">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-slate-title">{value}</dd>
    </div>
  )
}

/** 卷内文件只读详情（含电子原文下载） */
export default function FileDetailDrawer({ open, onOpenChange, target }: FileDetailDrawerProps) {
  const dictStore = useDictStore()
  const [downloading, setDownloading] = useState(false)

  const { data: d, isLoading } = useQuery({
    queryKey: ['file', 'detail', target?.recordId, target?.year],
    queryFn: () => FileApi.detail(target!.recordId, target!.year),
    enabled: open && !!target,
  })

  async function handleDownload() {
    if (!d) return
    setDownloading(true)
    await downloadOriginal(d.recordId, d.year, d.originalPath)
    setDownloading(false)
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent aria-describedby={undefined}>
        <DrawerHeader>
          <DrawerTitle>文件详情</DrawerTitle>
          <DrawerCloseButton />
        </DrawerHeader>
        <DrawerBody>
          {isLoading || !d ? (
            <div className="flex justify-center py-16">
              <Loader2 className="animate-spin text-primary" size={28} />
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <div className="font-mono text-xs font-semibold text-primary-dark">
                  {d.archiveNo} · 第 {d.seqNo} 件
                </div>
                <div className="mt-1 text-base font-semibold text-slate-title">{d.fileTitle}</div>
              </div>

              {/* 电子原文 */}
              <div className="rounded-card border border-[var(--color-border-light)] p-3">
                <div className="mb-2 text-xs text-[var(--text-faint)]">电子原文</div>
                {d.originalPath ? (
                  <div className="flex items-center gap-2">
                    <Paperclip size={16} className="shrink-0 text-primary" />
                    <span className="min-w-0 flex-1 truncate text-sm" title={originalDisplayName(d.originalPath)}>
                      {originalDisplayName(d.originalPath)}
                    </span>
                    {canPreview(d.originalPath) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => viewOriginal(d.recordId, d.year, d.originalPath)}
                      >
                        <Eye size={14} />
                        查看
                      </Button>
                    )}
                    <Button size="sm" loading={downloading} onClick={handleDownload}>
                      <Download size={14} />
                      下载
                    </Button>
                  </div>
                ) : (
                  <div className="text-sm text-slate-body">未上传</div>
                )}
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                <Row label="文件编号" value={show(d.fileNo)} />
                <Row label="责任者" value={show(d.responsible)} />
                <Row label="页数" value={show(d.pages)} />
                <Row
                  label="密级"
                  value={d.securityLevel ? dictStore.getLabel('security_level', d.securityLevel) : '—'}
                />
                <Row label="编制日期" value={show(d.compileDate)} />
                <Row label="归档日期" value={show(d.archiveDate)} />
                <Row label="主题词" value={show(d.keywords?.split(',').join('、'))} full />
                <Row label="图幅" value={show(d.drawingSize)} />
                <Row label="折合 A4" value={show(d.a4Equivalent)} />
                <Row label="橱号" value={show(d.cabinetNo)} />
                <Row label="抽屉号" value={show(d.drawerNo)} />
                <Row label="页次" value={show(d.pageStart)} />
                <Row label="库位号" value={show(d.locationNo)} />
                <Row label="项目名称" value={show(d.projectName)} full />
                <Row label="变更记载" value={show(d.changeRecord)} full />
                <Row label="备注" value={show(d.remark)} full />
              </dl>
            </div>
          )}
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  )
}
