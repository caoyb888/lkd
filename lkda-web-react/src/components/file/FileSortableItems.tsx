import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Trash2, Edit3, Paperclip, ArrowUp, ArrowDown } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { TableCell } from '@/components/ui/table'
import type { ArchiveFileListVO } from '@/types/vo'
import { cn } from '@/lib/utils'

/* 卷内文件列表的可拖拽行 / 卡片（FileListView 使用） */

const SECURITY_CLASS: Record<string, string> = {
  public: 'bg-green-500/15 text-green-300',
  internal: 'bg-blue-500/15 text-blue-300',
  secret: 'bg-yellow-500/15 text-yellow-300',
  confidential: 'bg-orange-500/15 text-orange-300',
  topsecret: 'bg-red-500/15 text-red-300',
}

interface ItemProps {
  file: ArchiveFileListVO
  canEdit: boolean
  onView: (f: ArchiveFileListVO) => void
  onEdit: (f: ArchiveFileListVO) => void
  onDelete: (f: ArchiveFileListVO) => void
}

/* ── 可拖拽表格行 ───────────────────────────────────────────── */
export function SortableTableRow({ file, canEdit, onView, onEdit, onDelete }: ItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: file.recordId })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <tr
      ref={setNodeRef}
      style={style}
      className={cn(
        'border-b border-[var(--color-border-light)] transition-colors',
        isDragging && 'bg-primary/5 opacity-60',
        !isDragging && 'hover:bg-[var(--color-bg-soft)]'
      )}
    >
      {canEdit && (
        <TableCell className="w-11 px-2 text-center">
          <div
            {...attributes}
            {...listeners}
            className="inline-flex cursor-grab text-[var(--text-faint)] hover:text-primary active:cursor-grabbing"
          >
            <GripVertical size={16} />
          </div>
        </TableCell>
      )}
      <TableCell className="text-center">{file.seqNo}</TableCell>
      <TableCell>
        <span className="text-xs text-slate-body">{file.fileNo || '—'}</span>
      </TableCell>
      <TableCell>
        <button
          type="button"
          onClick={() => onView(file)}
          className="inline-flex items-center gap-1 text-left font-medium text-slate-title hover:text-primary"
        >
          {file.fileTitle}
          {file.originalPath && <Paperclip size={12} className="shrink-0 text-primary" aria-label="有电子原文" />}
        </button>
      </TableCell>
      <TableCell>{file.responsible || '—'}</TableCell>
      <TableCell className="text-center">{file.pages ?? '—'}</TableCell>
      <TableCell className="text-center">
        {file.securityLevel ? (
          <span
            className={cn(
              'inline-flex items-center rounded-tag px-2 py-0.5 text-xs font-semibold',
              SECURITY_CLASS[file.securityLevel] ?? 'bg-[var(--color-bg-soft)] text-slate-body'
            )}
          >
            {file.securityLevelLabel || file.securityLevel}
          </span>
        ) : (
          '—'
        )}
      </TableCell>
      <TableCell>
        <span className="text-xs text-slate-body">{file.keywords || '—'}</span>
      </TableCell>
      <TableCell className="text-center">{file.archiveDate || '—'}</TableCell>
      <TableCell>
        {canEdit ? (
          <div className="flex items-center gap-1">
            <Button
              variant="link"
              size="sm"
              className="h-7 px-1.5 text-primary"
              onClick={() => onEdit(file)}
            >
              <Edit3 size={13} className="mr-0.5" />
              编辑
            </Button>
            <Button
              variant="link"
              size="sm"
              className="h-7 px-1.5 text-red-400"
              onClick={() => onDelete(file)}
            >
              <Trash2 size={13} className="mr-0.5" />
              删除
            </Button>
          </div>
        ) : (
          <span className="text-[var(--text-faint)]">—</span>
        )}
      </TableCell>
    </tr>
  )
}

/* ── 卡片 ───────────────────────────────────────────────────── */
interface CardProps extends ItemProps {
  /**
   * 显示"上移/下移"按钮（手机端，触摸拖拽容易误触）。
   * 第一项不传 onMoveUp、最后一项不传 onMoveDown 时按钮置灰。
   */
  moveButtons?: boolean
  onMoveUp?: () => void
  onMoveDown?: () => void
  /** 拖拽手柄（SortableCard 传入） */
  dragHandle?: React.ReactNode
  dragging?: boolean
  nodeRef?: (el: HTMLElement | null) => void
  style?: React.CSSProperties
}

/** 可拖拽卡片（电脑端卡片视图） */
export function SortableCard(props: ItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.file.recordId,
  })
  return (
    <FileCard
      {...props}
      nodeRef={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      dragging={isDragging}
      dragHandle={
        <div
          {...attributes}
          {...listeners}
          className="shrink-0 cursor-grab text-[var(--text-faint)] hover:text-primary active:cursor-grabbing"
        >
          <GripVertical size={18} />
        </div>
      }
    />
  )
}

/** 普通卡片（手机端，用上移/下移排序） */
export function FileCard({
  file,
  canEdit,
  onView,
  onEdit,
  onDelete,
  moveButtons,
  onMoveUp,
  onMoveDown,
  dragHandle,
  dragging,
  nodeRef,
  style,
}: CardProps) {
  return (
    <div
      ref={nodeRef}
      style={{ ...style, contain: 'layout paint' }}
      className={cn(
        'rounded-card border border-[var(--color-border-light)] bg-[var(--color-bg-main)] p-4 shadow-card',
        dragging && 'opacity-60 ring-2 ring-primary/30'
      )}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          {canEdit && dragHandle}
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
            {file.seqNo}
          </span>
          <button type="button" onClick={() => onView(file)} className="min-w-0 text-left">
            <div className="flex items-center gap-1 text-sm font-semibold text-slate-title">
              <span className="min-w-0 break-words">{file.fileTitle}</span>
              {file.originalPath && <Paperclip size={12} className="shrink-0 text-primary" aria-label="有电子原文" />}
            </div>
            <div className="text-xs text-[var(--text-faint)]">
              {file.fileNo || '无编号'}
            </div>
          </button>
        </div>
        {file.securityLevel && (
          <span
            className={cn(
              'shrink-0 rounded-tag px-2 py-0.5 text-[10px] font-semibold',
              SECURITY_CLASS[file.securityLevel] ?? 'bg-[var(--color-bg-soft)] text-slate-body'
            )}
          >
            {file.securityLevelLabel || file.securityLevel}
          </span>
        )}
      </div>

      <div className="mb-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-body">
        <div className="flex justify-between">
          <span className="text-[var(--text-faint)]">责任者</span>
          <span>{file.responsible || '—'}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--text-faint)]">页数</span>
          <span>{file.pages ?? '—'}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--text-faint)]">主题词</span>
          <span className="truncate text-right">{file.keywords || '—'}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[var(--text-faint)]">归档日期</span>
          <span>{file.archiveDate || '—'}</span>
        </div>
      </div>

      {canEdit && (
        <div className="flex items-center gap-2 border-t border-[var(--color-border-light)] pt-2.5">
          {moveButtons && (
            <>
              <Button
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0"
                aria-label="上移"
                disabled={!onMoveUp}
                onClick={onMoveUp}
              >
                <ArrowUp size={15} />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-9 w-9 shrink-0"
                aria-label="下移"
                disabled={!onMoveDown}
                onClick={onMoveDown}
              >
                <ArrowDown size={15} />
              </Button>
            </>
          )}
          <Button
            variant="outline"
            size="sm"
            className={cn('flex-1 text-xs', moveButtons ? 'h-9' : 'h-8')}
            onClick={() => onEdit(file)}
          >
            <Edit3 size={13} className="mr-1" />
            编辑
          </Button>
          <Button
            variant="outline"
            size="sm"
            className={cn(
              'flex-1 text-xs border-red-500/30 text-red-400 hover:bg-red-500/15',
              moveButtons ? 'h-9' : 'h-8'
            )}
            onClick={() => onDelete(file)}
          >
            <Trash2 size={13} className="mr-1" />
            删除
          </Button>
        </div>
      )}
    </div>
  )
}
