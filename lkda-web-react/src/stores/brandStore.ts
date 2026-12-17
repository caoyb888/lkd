import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * 品牌信息（系统名称 / 单位名称 / 打印封皮）。
 * 来源：后端 GET /api/system/branding（匿名可读，对应 application.yml → archive.brand.*）。
 * 本地持久化，避免首屏闪动；加载失败时沿用缓存或默认值，不打扰用户。
 */
export interface Branding {
  appName: string
  orgName: string
  coverShort: string
  archiveRoom: string
}

export const DEFAULT_BRANDING: Branding = {
  appName: '灵动档案系统',
  orgName: '灵动档案系统',
  coverShort: '灵动',
  archiveRoom: '档案室',
}

interface BrandState extends Branding {
  load: () => Promise<void>
}

function applyTitle(appName: string) {
  document.title = appName
}

export const useBrandStore = create<BrandState>()(
  persist(
    (set) => ({
      ...DEFAULT_BRANDING,
      load: async () => {
        try {
          // 使用原生 fetch：品牌信息非关键，失败不走全局错误提示
          const base = import.meta.env.VITE_API_BASE_URL || '/api'
          const res = await fetch(`${base}/system/branding`)
          if (!res.ok) return
          const body = (await res.json()) as { code: number; data?: Partial<Branding> }
          if (body.code !== 2000 || !body.data) return
          const next = { ...DEFAULT_BRANDING, ...stripEmpty(body.data) }
          applyTitle(next.appName)
          set(next)
        } catch {
          /* 离线或后端未启动：保持缓存值 */
        }
      },
    }),
    {
      name: 'lkda_brand',
      partialize: ({ appName, orgName, coverShort, archiveRoom }) => ({
        appName,
        orgName,
        coverShort,
        archiveRoom,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) applyTitle(state.appName)
      },
    }
  )
)

function stripEmpty(data: Partial<Branding>): Partial<Branding> {
  return Object.fromEntries(
    Object.entries(data).filter(([, v]) => typeof v === 'string' && v.trim() !== '')
  ) as Partial<Branding>
}
