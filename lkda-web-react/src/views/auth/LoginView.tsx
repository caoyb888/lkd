import { useState } from 'react'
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
  'w-full h-11 px-3 rounded-btn border border-[var(--color-border-medium)] bg-[var(--surface)] text-[15px] text-[var(--text)] placeholder:text-[var(--text-faint)] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20'

export default function LoginView() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { login } = useAuthStore()
  const { loadAll } = useDictStore()
  const { appName, orgName } = useBrandStore()
  const [loading, setLoading] = useState(false)
  const [shake, setShake] = useState(false)
  const [showPwd, setShowPwd] = useState(false)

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
    <div className="min-h-dvh flex bg-[var(--bg)]">
      {/* 左侧品牌区（电脑端）：纯色深靛，不加装饰 */}
      <aside className="hidden lg:flex w-[44%] max-w-[640px] flex-col justify-between bg-primary text-white p-12">
        <div className="flex items-center gap-3">
          <span className="rounded-[14px] bg-white/10 p-1">
            <BrandLogo size={36} />
          </span>
          <span className="text-lg font-semibold">{appName}</span>
        </div>
        <div>
          <h1 className="text-[32px] leading-tight font-semibold text-white">
            案卷与文件
            <br />
            全生命周期管理
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-white/70 max-w-[380px]">
            编目著录、归档审批、借阅流转、打印与销毁审批，在电脑和手机上都能处理。
          </p>
        </div>
        <p className="text-[13px] text-white/50">{showOrg ? orgName : ' '}</p>
      </aside>

      {/* 登录表单 */}
      <main className="flex-1 flex items-center justify-center px-5 py-10 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-[380px]">
          <div className="flex flex-col items-center text-center lg:items-start lg:text-left mb-8">
            <BrandLogo size={48} className="lg:hidden mb-4" />
            <h2 className="text-2xl font-semibold">登录</h2>
            <p className="mt-1.5 text-sm text-[var(--text-faint)]">
              {showOrg ? `${orgName} · ${appName}` : appName}
            </p>
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className={cn(
              'rounded-card border border-[var(--line)] bg-[var(--surface)] p-6 space-y-5',
              shake && 'animate-shake'
            )}
          >
            <div>
              <label htmlFor="login-username" className="block text-sm font-medium text-[var(--text)] mb-1.5">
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
              <label htmlFor="login-password" className="block text-sm font-medium text-[var(--text)] mb-1.5">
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
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-btn text-[var(--text-faint)] hover:text-[var(--text)]"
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
              className="w-full h-11 rounded-btn bg-primary text-white text-[15px] font-medium hover:bg-primary-hover active:bg-primary-dark disabled:opacity-70 inline-flex items-center justify-center gap-2"
            >
              {loading && <Loader2 size={17} className="animate-spin" />}
              {loading ? '登录中…' : '登录'}
            </button>
          </form>

          <p className="mt-6 text-center text-[13px] text-[var(--text-faint)]">忘记密码请联系档案管理员重置</p>
        </div>
      </main>
    </div>
  )
}
