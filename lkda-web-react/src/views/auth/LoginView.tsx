import { useState, useSyncExternalStore } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/authStore'
import { useDictStore } from '@/stores/dictStore'
import { useBrandStore } from '@/stores/brandStore'
import BrandLogo from '@/components/brand/BrandLogo'

const loginSchema = z.object({
  username: z.string().min(1, '请输入用户名'),
  password: z.string().min(1, '请输入密码'),
})

type LoginFormData = z.infer<typeof loginSchema>

const inputCls =
  'w-full h-11 px-3 rounded-btn border border-[var(--color-border-medium)] bg-white/90 text-[15px] text-[var(--text)] placeholder:text-[var(--text-faint)] outline-none transition-colors focus:bg-white focus:border-primary focus:ring-2 focus:ring-primary/20'

/*
 * 背景素材（Blender 预渲染，场景脚本见 design/login-3d/）。
 * 登录页是界面规范的唯一例外：允许 3D 流动背景、半透明玻璃卡片与柔和光效，色调限定静谧深靛。
 */
const ASSET = `${import.meta.env.BASE_URL}login/`
const POSTER = `${ASSET}login-bg.jpg`
const POSTER_MOBILE = `${ASSET}login-bg-mobile.jpg`

/**
 * 是否播放背景视频：仅宽屏（≥ lg）、未开启“减少动态效果”、未开启省流量时播放，
 * 其余情况只显示静态海报，不下载视频。
 */
const MOTION_QUERY = '(min-width: 1024px) and (prefers-reduced-motion: no-preference)'

function subscribeMotion(cb: () => void) {
  const mql = window.matchMedia(MOTION_QUERY)
  mql.addEventListener('change', cb)
  return () => mql.removeEventListener('change', cb)
}

function canPlayVideo() {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return window.matchMedia(MOTION_QUERY).matches && !conn?.saveData
}

export default function LoginView() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { login } = useAuthStore()
  const { loadAll } = useDictStore()
  const { appName, orgName } = useBrandStore()
  const [loading, setLoading] = useState(false)
  const [shake, setShake] = useState(false)
  const [showPwd, setShowPwd] = useState(false)
  const playVideo = useSyncExternalStore(subscribeMotion, canPlayVideo, () => false)
  const [videoReady, setVideoReady] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({ resolver: zodResolver(loginSchema) })

  const onSubmit = async (data: LoginFormData) => {
    setLoading(true)
    try {
      await login(data.username.trim(), data.password)
      // 一次性预加载全部字典（失败不阻塞登录）
      await loadAll().catch(() => {})
      const redirect = searchParams.get('redirect') || '/dashboard'
      navigate(redirect, { replace: true })
    } catch {
      setShake(true)
      setTimeout(() => setShake(false), 600)
    } finally {
      setLoading(false)
    }
  }

  const showOrg = !!orgName && orgName !== appName

  return (
    <div className="relative min-h-dvh overflow-hidden bg-primary-dark text-white">
      {/* ---------- 背景：海报 + 循环视频（同一画面铺满全屏，左右不分区） ---------- */}
      <div aria-hidden="true" className="absolute inset-0">
        <picture>
          <source media="(max-width: 1023px)" srcSet={POSTER_MOBILE} />
          <img
            src={POSTER}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        </picture>
        {playVideo && (
          <video
            className={cn(
              'absolute inset-0 h-full w-full object-cover transition-opacity duration-700',
              videoReady ? 'opacity-100' : 'opacity-0'
            )}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            poster={POSTER}
            onCanPlay={() => setVideoReady(true)}
          >
            <source src={`${ASSET}login-bg.webm`} type="video/webm" />
            <source src={`${ASSET}login-bg.mp4`} type="video/mp4" />
          </video>
        )}
        {/* 极淡的暗角：只为保证文字对比度，不改变画面色调 */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_32%_45%,transparent_35%,rgb(var(--brand-strong-rgb)/0.55)_100%)]" />
        <div className="absolute inset-0 bg-primary-dark/25 lg:bg-transparent" />
      </div>

      {/* ---------- 前景 ---------- */}
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[1480px] flex-col px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-8 lg:flex-row lg:items-stretch lg:px-14 lg:py-12">
        {/* 品牌文案（电脑端在左，手机端在上） */}
        <section className="flex flex-col items-center text-center lg:flex-1 lg:items-start lg:justify-between lg:pr-16 lg:text-left">
          <div className="flex flex-col items-center gap-3 pt-8 lg:flex-row lg:pt-0">
            <span className="rounded-[16px] bg-white/10 p-1 ring-1 ring-white/15 backdrop-blur-sm">
              <BrandLogo size={40} />
            </span>
            <span className="text-lg font-semibold tracking-wide text-white">{appName}</span>
          </div>

          <div className="hidden lg:block">
            <h1 className="text-[44px] font-semibold leading-[1.2] tracking-wide text-white">
              案卷与文件
              <br />
              全生命周期管理
            </h1>
            <p className="mt-5 max-w-[420px] text-[16px] leading-relaxed text-white/75">
              编目著录、归档审批、借阅流转、打印与销毁审批，在电脑和手机上都能处理。
            </p>
          </div>

          <p className="mt-2 text-[13px] text-white/60 lg:mt-0">{showOrg ? orgName : ' '}</p>
        </section>

        {/* 玻璃登录卡片 */}
        <main className="flex flex-1 items-center justify-center py-8 lg:w-[420px] lg:flex-none lg:py-0">
          <div className="w-full max-w-[400px]">
            <form
              onSubmit={handleSubmit(onSubmit)}
              noValidate
              className={cn(
                'space-y-5 rounded-[16px] border border-white/60 bg-white/[0.86] p-7 text-[var(--text)] ring-1 ring-primary-dark/5 backdrop-blur-xl backdrop-saturate-150 sm:p-8',
                shake && 'animate-shake'
              )}
            >
              <div className="mb-1">
                <h2 className="text-2xl font-semibold">登录</h2>
                <p className="mt-1.5 text-sm text-[var(--text-faint)]">
                  {showOrg ? `${orgName} · ${appName}` : appName}
                </p>
              </div>

              <div>
                <label htmlFor="login-username" className="mb-1.5 block text-sm font-medium text-[var(--text)]">
                  用户名
                </label>
                <input
                  id="login-username"
                  className={cn(inputCls, errors.username && 'border-red-700')}
                  autoComplete="username"
                  autoCapitalize="none"
                  placeholder="请输入用户名"
                  {...register('username')}
                />
                {errors.username && (
                  <p className="mt-1.5 flex items-center gap-1 text-[13px] text-red-700">
                    <AlertCircle size={13} />
                    {errors.username.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-sm font-medium text-[var(--text)]">
                  密码
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    className={cn(inputCls, 'pr-11', errors.password && 'border-red-700')}
                    type={showPwd ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="请输入密码"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd(!showPwd)}
                    aria-label={showPwd ? '隐藏密码' : '显示密码'}
                    className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-btn text-[var(--text-faint)] hover:text-[var(--text)]"
                  >
                    {showPwd ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                {errors.password && (
                  <p className="mt-1.5 flex items-center gap-1 text-[13px] text-red-700">
                    <AlertCircle size={13} />
                    {errors.password.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-btn bg-primary text-[15px] font-medium text-white hover:bg-primary-hover active:bg-primary-dark disabled:opacity-70"
              >
                {loading && <Loader2 size={17} className="animate-spin" />}
                {loading ? '登录中…' : '登录'}
              </button>

              <p className="text-center text-[13px] text-[var(--text-faint)]">忘记密码请联系档案管理员重置</p>
            </form>
          </div>
        </main>
      </div>
    </div>
  )
}
