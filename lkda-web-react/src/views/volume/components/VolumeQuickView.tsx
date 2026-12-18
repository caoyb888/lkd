import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { BookOpen, Edit3, Printer, X } from 'lucide-react'

import StatusTag from '@/components/StatusTag'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { VolumeApi } from '@/api/volume'
import { FileApi } from '@/api/file'
import type { ArchiveVolumeListVO } from '@/types/vo'

interface Props {
  volume: ArchiveVolumeListVO | null
  /** 列表里的状态值（含销毁待审批 10） */
  statusValue?: number
  onClose: () => void
}

/**
 * 电脑端案卷速览：点表格行从右侧滑出，不离开列表。
 * 不加遮罩、不锁滚动，可以边看边点下一行。
 */
export default function VolumeQuickView({ volume, statusValue, onClose }: Props) {
  const navigate = useNavigate()
  const open = !!volume

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ['volume', 'detail', volume?.recordId, volume?.year],
    queryFn: () => VolumeApi.detail(volume!.recordId, volume!.year),
    enabled: open,
  })
  const { data: files, isLoading: filesLoading } = useQuery({
    queryKey: ['file', 'byVolume', volume?.archiveNo, volume?.year],
    queryFn: () => FileApi.listByVolume(volume!.archiveNo, volume!.year),
    enabled: open,
  })

  if (!volume) return null

  const v = detail ?? volume
  const meta: [string, string | number | undefined | null][] = [
    ['年度', `${v.year} 年`],
    ['一级类目', v.categoryL1Label || v.categoryL1],
    ['保管期限', v.retentionPeriodLabel || v.retentionPeriod],
    ['密级', v.securityLevelLabel || v.securityLevel],
    ['份数', v.copies != null ? `${v.copies - (v.borrowedCopies ?? 0)} / ${v.copies} 在库` : undefined],
    ['立卷人', v.compiler],
    ...(detail
      ? ([
          ['立卷单位', detail.compileUnit],
          ['总页数', detail.totalPages],
          ['归档日期', detail.archiveDate],
        ] as [string, string | number | undefined | null][])
      : []),
  ]

  const canBorrow = volume.status === 3 && volume.inStock === 1 && volume.pendingDestroy !== 1

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => !o && onClose()} modal={false}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            // 点击其它表格行时只换内容，不关闭
            if ((e.target as HTMLElement)?.closest?.('[data-quickview-row]')) e.preventDefault()
          }}
          className="hidden md:flex fixed right-0 top-[56px] bottom-0 z-40 w-[460px] max-w-[90vw] flex-col bg-[var(--surface)] border-l border-[var(--line)] shadow-drawer data-[state=open]:animate-in data-[state=open]:slide-in-from-right data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right"
        >
          {/* 头部 */}
          <div className="px-6 pt-5 pb-4 border-b border-[var(--line)]">
            <div className="flex items-start justify-between gap-3">
              <span className="text-[13px] text-[var(--text-faint)] num break-all">{volume.archiveNo}</span>
              <DialogPrimitive.Close
                aria-label="关闭"
                className="-mt-1 -mr-2 w-8 h-8 flex items-center justify-center rounded-btn text-[var(--text-faint)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
              >
                <X size={18} />
              </DialogPrimitive.Close>
            </div>
            <DialogPrimitive.Title className="mt-1.5 text-lg font-semibold leading-snug text-[var(--text)]">
              {volume.volumeTitle}
            </DialogPrimitive.Title>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <StatusTag type="archive" value={statusValue ?? volume.status} />
              {volume.status === 3 && <StatusTag type="stock" value={volume.inStock} />}
            </div>
          </div>

          {/* 内容 */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
              {meta.map(([k, val]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-[12px] text-[var(--text-faint)]">{k}</dt>
                  <dd className="mt-0.5 text-sm text-[var(--text)] truncate">{val || val === 0 ? val : '—'}</dd>
                </div>
              ))}
              {detailLoading && <Skeleton className="h-10 col-span-2" />}
            </dl>

            <section>
              <h3 className="text-sm font-semibold text-[var(--text)]">
                卷内文件
                {files && <span className="ml-1.5 text-[var(--text-faint)] font-normal num">{files.length}</span>}
              </h3>
              {filesLoading ? (
                <Skeleton className="h-24 mt-3" />
              ) : !files?.length ? (
                <p className="mt-3 text-sm text-[var(--text-faint)]">暂无卷内文件</p>
              ) : (
                <ul className="mt-2 divide-y divide-[var(--line-soft)]">
                  {files.slice(0, 8).map((f) => (
                    <li key={f.recordId} className="flex items-baseline gap-3 py-2.5">
                      <span className="w-6 flex-shrink-0 text-[12px] text-[var(--text-faint)] num">{f.seqNo}</span>
                      <span className="flex-1 min-w-0 text-sm text-[var(--text)] truncate">{f.fileTitle}</span>
                      {f.pages != null && (
                        <span className="flex-shrink-0 text-[12px] text-[var(--text-faint)] num">{f.pages} 页</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {files && files.length > 8 && (
                <p className="mt-1 text-[12px] text-[var(--text-faint)]">还有 {files.length - 8} 份，进入详情查看全部</p>
              )}
            </section>
          </div>

          {/* 底部操作 */}
          <div className="px-6 py-4 border-t border-[var(--line)] flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/print/preview/${volume.recordId}?year=${volume.year}`)}
            >
              <Printer size={15} className="mr-1" />
              打印
            </Button>
            {volume.status === 0 && (
              <Button variant="outline" size="sm" onClick={() => navigate(`/volume/edit/${volume.recordId}?year=${volume.year}`)}>
                <Edit3 size={15} className="mr-1" />
                编辑
              </Button>
            )}
            <span className="flex-1" />
            <Button variant="outline" size="sm" onClick={() => navigate(`/volume/detail/${volume.recordId}?year=${volume.year}`)}>
              查看详情
            </Button>
            {canBorrow && (
              <Button size="sm" onClick={() => navigate(`/borrow/apply/${encodeURIComponent(volume.archiveNo)}`)}>
                <BookOpen size={15} className="mr-1" />
                申请借阅
              </Button>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
