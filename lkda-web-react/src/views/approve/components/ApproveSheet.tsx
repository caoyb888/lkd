import { useState } from 'react'
import { toast } from 'sonner'
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerBody,
  DrawerFooter,
  DrawerCloseButton,
} from '@/components/ui/drawer'
import { Button } from '@/components/ui/button'

export type ApproveSheetMode = 'pass' | 'back'

interface Props {
  /** 打开时传入要处理的案卷，关闭时为 null */
  target: { archiveNo: string; volumeTitle: string } | null
  mode: ApproveSheetMode
  passLabel: string
  backLabel: string
  loading?: boolean
  onClose: () => void
  /** 退回时 opinion 一定非空；通过时可能为空 */
  onSubmit: (opinion: string | undefined) => void
}

/**
 * 审批确认弹层（审批队列与案卷详情共用）。
 * 通过：意见选填，一个主按钮；退回：原因必填，只显示退回按钮，避免误点通过。
 */
export default function ApproveSheet({ target, mode, passLabel, backLabel, loading, onClose, onSubmit }: Props) {
  const [opinion, setOpinion] = useState('')
  const [lastTarget, setLastTarget] = useState(target)
  // 换了案卷就清空上一次填写的意见
  if (target !== lastTarget) {
    setLastTarget(target)
    setOpinion('')
  }

  const isBack = mode === 'back'

  function submit() {
    const text = opinion.trim()
    if (isBack && !text) {
      toast.error(`请填写${backLabel}原因`)
      return
    }
    onSubmit(text || undefined)
  }

  return (
    <Drawer open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent className="max-md:top-auto max-md:max-h-[85dvh]">
        <DrawerHeader>
          <DrawerTitle>{isBack ? backLabel : passLabel}</DrawerTitle>
          <DrawerCloseButton />
        </DrawerHeader>

        <DrawerBody className="space-y-4">
          {target && (
            <div className="rounded-card bg-[var(--surface-2)] px-4 py-3">
              <div className="text-[15px] font-medium text-[var(--text)] leading-snug">{target.volumeTitle}</div>
              <div className="mt-1 text-[13px] text-[var(--text-faint)] num">{target.archiveNo}</div>
            </div>
          )}
          <div>
            <label htmlFor="approve-opinion" className="mb-1.5 block text-sm font-medium text-[var(--text)]">
              {isBack ? `${backLabel}原因` : '审批意见'}
              <span className="ml-1 text-xs font-normal text-[var(--text-faint)]">{isBack ? '（必填，立卷人会看到）' : '（选填）'}</span>
            </label>
            <textarea
              id="approve-opinion"
              value={opinion}
              onChange={(e) => setOpinion(e.target.value)}
              placeholder={isBack ? '例如：卷内文件缺页，请补齐后重新提交' : '同意'}
              autoFocus={isBack}
              rows={4}
              className="w-full resize-none rounded-btn border border-[var(--color-border-medium)] bg-[var(--surface)] px-3 py-2.5 text-[15px] text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>
        </DrawerBody>

        <DrawerFooter className="max-md:flex-row">
          <Button variant="outline" className="max-md:flex-1 h-11 md:h-10" onClick={onClose} disabled={loading}>
            取消
          </Button>
          <Button
            className="max-md:flex-1 h-11 md:h-10"
            loading={loading}
            onClick={submit}
          >
            {isBack ? backLabel : passLabel}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}
