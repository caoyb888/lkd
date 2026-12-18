import { create } from 'zustand'

/**
 * 跨组件的界面状态。
 * actionBars：当前挂载的底部操作栏数量。手机端有操作栏时隐藏底部导航，
 * 两者都固定在屏幕底部，同时显示会互相遮挡。
 */
interface UiState {
  actionBars: number
  registerActionBar: () => () => void
}

export const useUiStore = create<UiState>((set) => ({
  actionBars: 0,
  registerActionBar: () => {
    set((s) => ({ actionBars: s.actionBars + 1 }))
    return () => set((s) => ({ actionBars: Math.max(0, s.actionBars - 1) }))
  },
}))
